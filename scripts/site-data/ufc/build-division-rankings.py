"""Fit and publish MMA Matlock's independent UFC division rankings."""

import argparse
import csv
import hashlib
import io
import json
import math
import re
import unicodedata
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from urllib.request import urlopen
from zoneinfo import ZoneInfo

import numpy as np
from scipy.optimize import minimize
from scipy.special import expit


ROOT = Path(__file__).resolve().parents[3]
MIRROR = "https://raw.githubusercontent.com/Greco1899/scrape_ufc_stats/main/"
ROSTER_URL = ("https://github.com/MatlockFT/Matlock/releases/download/"
              "ufc-roster-data/ufc-roster-state.json")
DIVISIONS = {
    "Flyweight": 125, "Bantamweight": 135, "Featherweight": 145,
    "Lightweight": 155, "Welterweight": 170, "Middleweight": 185,
    "Light Heavyweight": 205, "Heavyweight": 265,
    "Women's Strawweight": 115, "Women's Flyweight": 125,
    "Women's Bantamweight": 135,
}
OUTCOMES = {"W/L": 1.0, "D/D": 0.5, "L/W": 0.0, "NC/NC": None}
MIN_BOUTS = 2
ACTIVITY_DAYS = 730
HALF_LIFE = 1095
RIDGE = 0.5
TUNING_START = date(2024, 7, 1)
HOLDOUT_START = date(2025, 7, 1)
HOLDOUT_END = date(2026, 11, 21)
EVENT_ALIASES = {
    "UFC Fight Night: Lopes vs. Silva": "Noche UFC: Lopes vs. Silva",
    "UFC Fight Night: Grasso vs. Shevchenko 2": "Noche UFC: Grasso vs. Shevchenko 2",
}

# UFC profile slug to alternate spellings appearing in the fight ledger.
ALIASES = {
    "billy-goff": ("Billy Ray Goff",),
    "dariya-zheleznyakova": ("Daria Zhelezniakova",),
    "heili-alateng": ("Alatengheili",),
    "hector-de-sousa-santiago": ("Hector Santiago",),
    "jim-crute": ("Jimmy Crute",),
    "jose-miguel-delgado": ("Jose Delgado",),
    "luis-rodriguez": ("Luis Ronaldo Rodriguez",),
    "mairon-santos-alves": ("Mairon Santos",),
    "matthieu-letho-duclos": ("Matthieu Duclos",),
    "mizuki-inoue": ("Mizuki",),
    "montserrat-conejo": ("Montserrat Conejo Ruiz",),
    "phillip-hawes": ("Phil Hawes",),
    "robert-valentin-frey": ("Robert Valentin",),
    "stephanie-bruna-luciano": ("Stephanie Luciano",),
    "victor-valenzuela-0": ("Victor Valenzuela",),
    "zachary-reese": ("Zach Reese",),
}


@dataclass(frozen=True)
class Bout:
    day: date
    event: str
    division: str
    a: str
    b: str
    outcome: float | None
    link: str


def download(url):
    with urlopen(url, timeout=25) as response:
        return response.read()


def read_csv(contents):
    return csv.DictReader(io.StringIO(contents.decode("utf-8-sig"), newline=""))


def normalized(name):
    folded = unicodedata.normalize("NFKD", name.casefold())
    return re.sub(r"[^a-z0-9]", "", folded)


def slug(url):
    return urlsplit(url).path.rstrip("/").rsplit("/", 1)[-1]


def read_bouts(event_csv, results_csv, cutoff):
    events = {}
    for row in read_csv(event_csv):
        name = row["EVENT"].strip()
        day = datetime.strptime(row["DATE"].strip(), "%B %d, %Y").date()
        if events.setdefault(name, day) != day:
            raise ValueError(f"Event name has multiple dates: {name}")
    bouts = {}
    for row in read_csv(results_csv):
        event = row["EVENT"].strip()
        event = EVENT_ALIASES.get(event, event)
        event_name = event.casefold()
        if event_name.startswith(("dana white", "dwcs")) or "road to ufc" in event_name:
            continue
        day = events[event]
        if day > cutoff:
            continue
        weight = row["WEIGHTCLASS"].strip().replace("’", "'")
        division = next((d for d in sorted(DIVISIONS, key=len, reverse=True) if d in weight), None)
        if not division or weight in {"Super Heavyweight Bout"}:
            continue
        a, b = (normalized(name.strip()) for name in row["BOUT"].split(" vs. "))
        link = row["URL"].strip().replace("http://", "https://", 1)
        if a == b or not a or not b or not re.fullmatch(
                r"https://(?:www\.)?ufcstats\.com/fight-details/[0-9a-f]{16}", link):
            raise ValueError(f"Invalid bout: {row['BOUT']} ({link})")
        bout = Bout(day, event, division, a, b, OUTCOMES[row["OUTCOME"].strip()], link)
        if bouts.setdefault(slug(link), bout) != bout:
            raise ValueError(f"Conflicting results for {link}")
    return list(bouts.values())


def reconcile_identities(roster, fighters_csv, crosswalk, bouts):
    """Use stable UFCStats IDs, exact names and recorded aliases. Skip collisions."""
    names_by_stats_id = {
        slug(row["URL"]): f"{row['FIRST']} {row['LAST']}" for row in read_csv(fighters_csv)
    }
    ambiguous_names = {k for k, n in Counter(
        normalized(name) for name in names_by_stats_id.values()).items() if n > 1}
    names_in_bouts = {name for bout in bouts for name in (bout.a, bout.b)}
    crosswalk_by_id = defaultdict(list)
    for stats_id, fighter_id in crosswalk.items():
        if stats_id in names_by_stats_id:
            crosswalk_by_id[fighter_id].append(names_by_stats_id[stats_id])
    owners = defaultdict(set)
    for fighter in roster["canonicalFighters"]:
        url = fighter["canonicalUrl"]
        fighter_id = slug(url)
        urls = [url, *fighter.get("profileAliases", []), *fighter.get("activeProfileUrls", [])]
        names = [fighter["name"]]
        for official_url in urls:
            alias_id = slug(official_url)
            names.extend([alias_id, *ALIASES.get(alias_id, ()), *crosswalk_by_id[alias_id]])
        for name in {normalized(name) for name in names} & names_in_bouts:
            if name not in ambiguous_names:
                owners[name].add(fighter_id)
    return {name: next(iter(ids)) for name, ids in owners.items() if len(ids) == 1}, ambiguous_names


class DivisionModel:
    def __init__(self, bouts):
        self.bouts = [bout for bout in bouts if bout.outcome is not None]
        names = sorted({name for bout in self.bouts for name in (bout.a, bout.b)})
        self.fighters = {name: index for index, name in enumerate(names)}
        self.days = np.array([bout.day.toordinal() for bout in self.bouts], dtype=int)
        self.a = np.array([self.fighters[bout.a] for bout in self.bouts], dtype=int)
        self.b = np.array([self.fighters[bout.b] for bout in self.bouts], dtype=int)
        self.outcomes = np.array([bout.outcome for bout in self.bouts])

    def fit(self, as_of, half_life, ridge):
        past = self.days <= as_of.toordinal()
        a, b, targets = self.a[past], self.b[past], self.outcomes[past]
        weights = np.exp2((self.days[past] - as_of.toordinal()) / half_life)
        size = len(self.fighters)

        def loss(scores):
            margin = scores[a] - scores[b]
            cost = np.dot(weights, np.logaddexp(0, margin) - targets * margin)
            residual = weights * (expit(margin) - targets)
            grad = np.bincount(a, residual, minlength=size) - np.bincount(b, residual, minlength=size)
            return cost + ridge * np.dot(scores, scores) / 2, grad + ridge * scores

        fit = minimize(loss, np.zeros(size), jac=True, method="L-BFGS-B",
                       options={"maxiter": 400, "gtol": 1e-7, "ftol": 1e-12})
        if not fit.success:
            raise RuntimeError(f"Rating fit did not converge: {fit.message}")
        return fit.x

    def backtest(self, start, end, half_life, ridge):
        losses, baseline_losses = [], []
        for card_day in np.unique(self.days[(self.days >= start.toordinal()) &
                                           (self.days <= end.toordinal())]):
            card = self.days == card_day
            # Freeze the entire day's board before any result from that day's cards.
            scores = self.fit(date.fromordinal(int(card_day) - 1), half_life, ridge)
            margin = scores[self.a[card]] - scores[self.b[card]]
            losses.extend(np.logaddexp(0, margin) - self.outcomes[card] * margin)
            past = self.days < card_day
            size = len(self.fighters)
            weights = np.exp2((self.days[past] - (card_day - 1)) / half_life)
            target = self.outcomes[past]
            win_mass = (np.bincount(self.a[past], weights * target, minlength=size)
                        + np.bincount(self.b[past], weights * (1 - target), minlength=size))
            loss_mass = (np.bincount(self.a[past], weights * (1 - target), minlength=size)
                         + np.bincount(self.b[past], weights * target, minlength=size))
            baseline = np.log((1 + win_mass) / (1 + loss_mass))
            baseline_margin = baseline[self.a[card]] - baseline[self.b[card]]
            baseline_losses.extend(np.logaddexp(0, baseline_margin) - self.outcomes[card] * baseline_margin)
        return losses, baseline_losses


def evaluate(models, start, end, half_life, ridge):
    evaluations = [model.backtest(start, end, half_life, ridge) for model in models.values()]
    losses = [loss for scores, _ in evaluations for loss in scores]
    baseline_losses = [loss for _, baseline in evaluations for loss in baseline]
    if not losses:
        return None
    return {"start": start.isoformat(), "end": end.isoformat(), "bouts": len(losses),
            "logLoss": round(float(np.mean(losses)), 6),
            "recordOnlyLogLoss": round(float(np.mean(baseline_losses)), 6),
            "evenOddsLogLoss": round(math.log(2), 6)}


def make_snapshot(roster, bouts, models, overrides, as_of, hashes):
    history = defaultdict(lambda: defaultdict(list))
    for bout in sorted(bouts, key=lambda bout: bout.day, reverse=True):
        history[bout.a][bout.division].append((bout, bout.outcome))
        other_result = None if bout.outcome is None else 1 - bout.outcome
        history[bout.b][bout.division].append((bout, other_result))
    scores = {division: model.fit(as_of, HALF_LIFE, RIDGE) for division, model in models.items()}
    ranked, unranked = defaultdict(list), defaultdict(list)
    unclassified = 0
    active_count = 0
    for fighter in roster["canonicalFighters"]:
        profile = fighter["canonicalUrl"]
        fighter_id = slug(profile)
        status = fighter.get("status", "").casefold()
        if (not fighter["active"] or fighter_id in overrides or fighter_id == "testy-test"
                or status in {"inactive", "retired", "not fighting"}):
            continue
        if not re.fullmatch(r"https://www\.ufc\.com/athlete/[-a-zA-Z0-9]+", profile):
            raise ValueError(f"Invalid roster URL: {profile}")
        active_count += 1
        divisions = history[fighter_id]
        if divisions:
            division = max(divisions, key=lambda name: divisions[name][0][0].day)
        else:
            division = fighter.get("division")
        if division not in DIVISIONS:
            unclassified += 1
            continue
        meetings = divisions[division]
        results = [(bout, result) for bout, result in meetings if result is not None]
        record = Counter(result for _, result in results)
        entry = {
            "name": fighter["name"], "profile": profile,
            "record": f"{record[1.0]}-{record[0.0]}-{record[0.5]}", "bouts": len(results),
        }
        if meetings:
            entry.update(lastBout=meetings[0][0].day.isoformat(), lastBoutUrl=meetings[0][0].link)
        if len(results) < MIN_BOUTS:
            entry["status"] = "Provisional"
            unranked[division].append(entry)
        elif (as_of - results[0][0].day).days > ACTIVITY_DAYS:
            entry["status"] = "Inactive"
            unranked[division].append(entry)
        else:
            value = scores[division][models[division].fighters[fighter_id]]
            entry["rating"] = round(float(1500 + (400 / math.log(10)) * value), 1)
            ranked[division].append(entry)

    boards = []
    for division, limit in DIVISIONS.items():
        board = sorted(ranked[division], key=lambda entry: (
            -entry["rating"], -entry["bouts"], entry["name"].casefold(), entry["profile"]))
        for index, entry in enumerate(board, start=1):
            entry["rank"] = index
        waiting = sorted(unranked[division], key=lambda entry: (entry["status"], entry["name"].casefold()))
        if not board:
            raise ValueError(f"No eligible fighters for {division}")
        boards.append({"name": division, "slug": division.lower().replace("'", "").replace(" ", "-"),
                       "limit": limit, "ranked": board, "unranked": waiting})
    return {
        "version": 1, "asOf": as_of.isoformat(), "rosterCheckedAt": roster["checkedAt"],
        "latestEvent": max(bouts, key=lambda bout: bout.day).event,
        "latestResultDate": max(bout.day for bout in bouts).isoformat(),
        "activeCount": active_count, "unclassified": unclassified,
        "rankedCount": sum(len(board["ranked"]) for board in boards),
        "scoredBouts": sum(len(model.bouts) for model in models.values()),
        "minimumBouts": MIN_BOUTS, "activityDays": ACTIVITY_DAYS,
        "halfLifeDays": HALF_LIFE, "ridge": RIDGE,
        "inputSha256": hashes, "divisions": boards,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--results-dir", type=Path, help="UFCStats CSV directory. Defaults to the site's public mirror.")
    parser.add_argument("--roster", type=Path, help="UFC roster-state JSON. Defaults to the roster tracker release.")
    parser.add_argument("--as-of", type=date.fromisoformat, default=datetime.now(ZoneInfo("America/Chicago")).date())
    parser.add_argument("--output", type=Path, default=ROOT / "_data/ufc_division_rankings.json")
    parser.add_argument("--backtest", action="store_true", help="Evaluate the published model on the frozen holdout.")
    parser.add_argument("--tune", action="store_true", help="Print the development-period grid without writing a snapshot.")
    args = parser.parse_args()

    filenames = ["ufc_event_details.csv", "ufc_fight_results.csv", "ufc_fighter_details.csv"]
    inputs = [(args.results_dir / name).read_bytes() if args.results_dir else download(MIRROR + name)
              for name in filenames]
    roster_bytes = args.roster.read_bytes() if args.roster else download(ROSTER_URL)
    roster = json.loads(roster_bytes)
    roster_day = datetime.fromisoformat(roster["checkedAt"]).astimezone(ZoneInfo("America/Chicago")).date()
    if not 0 <= (args.as_of - roster_day).days <= 7 or roster["activeCount"] < 500:
        raise ValueError("Roster is stale, incomplete, or newer than the requested snapshot.")
    index_bytes = (ROOT / "assets/data/matchmaker/historical-universe.json").read_bytes()
    overrides_bytes = (ROOT / "_data/matchmaker-roster-overrides.json").read_bytes()
    crosswalk = json.loads(index_bytes)["statsIdToCanonicalId"]
    overrides = json.loads(overrides_bytes)
    bouts = read_bouts(*inputs[:2], args.as_of)
    identities, ambiguous = reconcile_identities(roster, inputs[2], crosswalk, bouts)
    bouts = [
        Bout(b.day, b.event, b.division, identities.get(b.a, f"stats:{b.a}"),
             identities.get(b.b, f"stats:{b.b}"), b.outcome, b.link)
        for b in bouts if not {b.a, b.b} & ambiguous
    ]
    if any(b.a == b.b for b in bouts) or len(bouts) < 8000:
        raise ValueError("Alias collision or incomplete fight history.")
    if (args.as_of - max(b.day for b in bouts)).days > 35:
        raise ValueError("Fight results are stale. Refresh the UFCStats CSVs before publishing.")
    models = {division: DivisionModel([b for b in bouts if b.division == division])
              for division in DIVISIONS}
    if args.tune:
        for half_life in (365, 730, 1095, 1460):
            for ridge in (0.1, 0.25, 0.5, 1.0):
                print(half_life, ridge, evaluate(models, TUNING_START, HOLDOUT_START - timedelta(days=1),
                                                half_life, ridge))
        return

    input_labels = filenames + ["roster", "identityIndex", "rosterOverrides"]
    input_contents = inputs + [roster_bytes, index_bytes, overrides_bytes]
    hashes = {name: hashlib.sha256(contents).hexdigest()
              for name, contents in zip(input_labels, input_contents, strict=True)}
    snapshot = make_snapshot(roster, bouts, models, overrides, args.as_of, hashes)
    if args.backtest:
        print("Holdout:", evaluate(models, HOLDOUT_START, min(HOLDOUT_END, args.as_of), HALF_LIFE, RIDGE))
    with TemporaryDirectory(dir=args.output.parent) as directory:
        temporary = Path(directory) / args.output.name
        temporary.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n",
                             encoding="utf-8", newline="\n")
        temporary.replace(args.output)
    print(f"{snapshot['rankedCount']} ranked across {len(DIVISIONS)} divisions, "
          f"{snapshot['scoredBouts']} scored bouts through {snapshot['latestResultDate']}, "
          f"{snapshot['unclassified']} roster profiles without a supported division.")


if __name__ == "__main__":
    main()
