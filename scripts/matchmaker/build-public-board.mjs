import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const engine = require('../../assets/matchmaker-engine.js');
const publicMatchmaker = require('../../assets/matchmaker-public.js');

export function buildPublicBoard(data) {
  if (!Array.isArray(data.fighters) || !Array.isArray(data.events) || !data.events.length) {
    throw new Error('Invalid Matchmaker source data');
  }

  const fighterIndex = new Map(data.fighters.map(fighter => [fighter.id, fighter]));
  return {
    events: data.events.map(event => {
      const ctx = { event, asOf: data.generatedAt, locks: [], overrides: {} };
      const participants = new Map();
      for (const bout of event.bouts) {
        for (const entry of bout.fighters || []) {
          if (entry?.id && !participants.has(entry.id)) participants.set(entry.id, entry);
        }
      }
      const profile = fighter => ({
        name: fighter.name,
        record: fighter.record,
        rank: engine.rank(fighter, ctx),
        image: participants.get(fighter.id)?.image || fighter.image || undefined
      });
      const cards = [];
      for (const [id, entry] of participants) {
        const fighter = fighterIndex.get(id);
        if (!fighter?.active) continue;
        const historyVerified = !data.sources?.meetings || fighter.meetingCoverage?.verified === true;
        const recommendations = historyVerified
          ? publicMatchmaker.selectRecommendations(fighter, data.fighters, engine, ctx)
          : [];
        cards.push({
          ...profile(fighter),
          result: entry.result,
          division: engine.division(fighter, ctx),
          historyVerified,
          opponents: recommendations.map(recommendation => profile(recommendation.fighter))
        });
      }
      const { id, title, date, source } = event;
      return { id, title, date, source, cards };
    })
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const output = process.argv[2] || '_site/assets/data/matchmaker/public-board.json';
  const data = JSON.parse(await readFile(new URL('../../assets/data/matchmaker/current.json', import.meta.url), 'utf8'));
  const board = buildPublicBoard(data);
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(board) + '\n');
  console.log(`Built Matchmaker recommendations for ${board.events.length} events.`);
}
