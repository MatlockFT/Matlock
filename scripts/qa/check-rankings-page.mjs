import fs from 'node:fs';
import assert from 'node:assert/strict';
import {scopeDivisions} from '../site-data/ufc/ranking-scope.mjs';

const root=process.argv[2] || '_site';
const html=fs.readFileSync(root+'/rankings/index.html','utf8');
const redirect=fs.readFileSync(root+'/ufc-rankings/index.html','utf8');
const standings=JSON.parse(fs.readFileSync('_data/ufc_division_rankings.json','utf8'));
const movement=JSON.parse(fs.readFileSync('_data/matlock_rank_movement.json','utf8'));
assert.match(redirect,/\/rankings\//,'Old URL must redirect to the new one');
assert.match(html,/data-ranking-scope-button="ufc" aria-pressed="true"/);
assert.match(html,/data-ranking-scope-button="global" aria-pressed="false"/);
assert.doesNotMatch(html,/UFC · RIZIN · PFL\/MVP/);
const split=html.indexOf('id="rankings-global" data-ranking-scope="global"');
const ufcStart=html.indexOf('id="rankings-ufc" data-ranking-scope="ufc"');
const end=html.indexOf('id="division-fight-preview"');
assert(ufcStart>=0 && split>ufcStart && end>split);
const panels={ufc:html.slice(ufcStart,split),global:html.slice(split,end)};
assert.match(panels.global,/^id="rankings-global" data-ranking-scope="global" hidden/);
assert.doesNotMatch(panels.ufc,/division-rankings__promotion--(?!ufc\b)[a-z]+/i);
for (const [scope,panel] of Object.entries(panels)) {
  const sections=[...panel.matchAll(/<section class="division-rankings__board" id="([^"]+)"[\s\S]*?<\/section>/g)];
  let expected=0, expectedMovement=0;
  for (const d of scopeDivisions(standings,scope)) {
    const ranked=d.ranked, unranked=d.unranked||[];
    if (!ranked.length && !unranked.length) continue;
    expected++;
    const id=(scope==='global'?'global-':'')+d.slug;
    const section=sections.find(m=>m[1]===id)?.[0];
    assert(section,'Missing '+id);
    const ranks=[...section.matchAll(/class="division-rankings__rank">\s*(\d+)\s*<\/td>/g)].map(m=>Number(m[1]));
    assert.deepEqual(ranks,ranked.slice(1).map((_,i)=>i+2),'Noncontiguous ranks in '+id);
    const identities=[...section.matchAll(/data-fight-preview-trigger="([^"]+)"/g)].map(m=>m[1]);
    assert.deepEqual(identities,[...ranked,...unranked].map(f=>f.id),'Wrong fighter order or membership in '+id);
    const changes=movement.scopes[scope][d.slug]||{};
    for (const [key,change] of Object.entries(changes)) {
      assert(ranked.some(r=>r.id===key),'Movement for fighter outside scope');
      assert(change.delta==='new'||Number.isInteger(change.delta)&&change.delta!==0);
      assert(change.reason&&change.changedOn);
    }
    expectedMovement+=Object.keys(changes).length;
  }
  assert.equal(sections.length,expected,'Unexpected division boards');
  assert.equal([...panel.matchAll(/data-movement-date="/g)].length,expectedMovement,'Movement marker count differs from verified projection');
}
assert.equal(new Set([...html.matchAll(/\bid="((?:global-)?[a-z-]+-title)"/g)].map(m=>m[1])).size,[...html.matchAll(/\bid="((?:global-)?[a-z-]+-title)"/g)].length,'Duplicate division heading IDs');
console.log('Built rankings route, redirect, both scopes, rank positions, fighter counts and movement markers verified.');
