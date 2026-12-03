# UFC divisional rankings

The public page at `/ufc-rankings/` uses a checked-in snapshot rendered by Jekyll. The division links and tables work without JavaScript. JavaScript adds single-division navigation and fighter search. The site uses the same GitHub Pages publishing flow as the roster tracker.

## Refresh

Run from the repository root with Python 3.12. The first command installs the versions used for the initial snapshot.

```sh
python -m pip install "numpy==2.5.2" "scipy==1.18.0" "tzdata==2026.3"
python scripts/site-data/ufc/build-division-rankings.py
```

The generator downloads the latest roster state and the same public UFCStats CSV mirror used by Matchmaker. To reproduce a past snapshot, supply archived inputs and the ranking date. `--results-dir` accepts the directory containing `ufc_event_details.csv`, `ufc_fight_results.csv`, and `ufc_fighter_details.csv`. Use `--roster` for a local roster-state JSON and `--as-of YYYY-MM-DD` for the cutoff in America/Chicago. The snapshot records input hashes and dates. Review the cutoff, division counts, and output diff before publishing.

## Model and eligibility

- The model fits a regularized Bradley–Terry rating independently per division using SciPy's L-BFGS-B solver. Each bout receives a weight of `2^(-days_since_bout / 1095)`. The penalty is `0.5 * sum(skill^2) / 2`, and the displayed rating is `1500 + 400 * skill / ln(10)`.
- Completed standard-division UFC bouts train the model, including former athletes. Standalone contender and qualifier cards, catchweights, no contests, and disputed name matches contribute no training signal. Draws train with a target of 0.5. Title bouts, finishes, and decisions have the same result weight.
- Eligibility uses the active canonical roster and verified departure overrides. The public board assigns one division from the latest supported UFC weight-class bout, with a roster-listed class as the fallback for a debut. Two scored bouts in that division and a scored bout within 730 days are required for a rank. Other fighters with an identified division can appear under the unranked roster.
- The identity join uses the existing UFCStats-to-profile crosswalk, exact normalized names, and verified aliases. No ranking values, title privileges, odds, or cross-division ratings enter the model. Ratings displayed to one decimal sort descending, then by number of scored bouts and fighter name.

## Backtest

The initial parameters minimize log loss on a 16-combination grid from July 2024 through June 2025. On each card date the model is fit only on earlier dates. On the separate July 2025 to November 2026 holdout, log loss for 749 bouts was 0.6812, compared with 0.6826 for a recency-weighted division record baseline and 0.6931 for even odds. The model's measured improvement over record alone was small. Draws are scored with a target of 0.5. Use `--backtest` to rerun the fixed holdout and `--tune` to print the development-period grid.
