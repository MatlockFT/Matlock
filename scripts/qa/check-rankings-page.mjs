import fs from 'node:fs';
import assert from 'node:assert/strict';

const root=process.argv[2] || '_site';
const html=fs.readFileSync(root+'/rankings/index.html','utf8');
const redirect=fs.readFileSync(root+'/ufc-rankings/index.html','utf8');
const standings=JSON.parse(fs.readFileSync('_data/ufc_division_rankings.json','utf8'));
const movement=JSON.parse(fs.readFileSync('_data/matlock_rank_movement.json','utf8'));
assert.match(redirect,/\/rankings\//,'Old URL must redirect to the new one');
assert.match(html,/data-ranking-scope-button="ufc" aria-pressed="false"/);
assert.match(html,/data-ranking-scope-button="global" aria-pressed="true"/);
assert.doesNotMatch(html,/UFC · RIZIN · PFL\/MVP/);
const split=html.indexOf('id="rankings-global" data-ranking-scope="global"');
const ufcStart=html.indexOf('id="rankings-ufc" data-ranking-scope="ufc"');
const end=html.indexOf('id="division-fight-preview"');
assert(split>=0 && ufcStart>split && end>ufcStart);
const panels={global:html.slice(split,ufcStart),ufc:html.slice(ufcStart,end)};
assert.match(html,/data-active-ranking-scope="global"/);
assert.match(panels.global,/^id="rankings-global" data-ranking-scope="global">/);
assert.match(panels.ufc,/^id="rankings-ufc" data-ranking-scope="ufc" hidden/);
assert.doesNotMatch(html,/members\.mmamatlock\.com\/referee-report\?view=fighters(?:&amp;|&)q=/,'No fallback searches');
assert(html.indexOf('data-ranking-scope-button="global"') < html.indexOf('data-ranking-scope-button="ufc"'),'Global first');
assert.doesNotMatch(panels.ufc,/division-rankings__promotion--(?!ufc\b)[a-z]+/i);
for (const [scope,panel] of Object.entries(panels)) {
  const sections=[...panel.matchAll(/<section class="division-rankings__board" id="([^"]+)"[\s\S]*?<\/section>/g)];
  let expected=0, expectedMovement=0;
  for (const d of standings.divisions) {
    const filter=r=>scope==='global'||r.promotion==='UFC';
    const ranked=d.ranked.filter(filter), unranked=(d.unranked||[]).filter(filter);
    if (!ranked.length && !unranked.length) continue;
    expected++;
    const id=(scope==='global'?'global-':'')+d.slug;
    const section=sections.find(m=>m[1]===id)?.[0];
    assert(section,'Missing '+id);
    const ranks=[...section.matchAll(/class="division-rankings__rank">\s*(\d+)\s*<\/td>/g)].map(m=>Number(m[1]));
    assert.deepEqual(ranks,ranked.slice(1).map((_,i)=>i+2),'Noncontiguous ranks in '+id);
    const expectedRows=[...ranked,...unranked];
    const rendered=[...section.matchAll(/data-fight-preview-trigger="([^"]+)">\s*([\s\S]*?)(?:<\/a>|<\/span>)/g)];
    assert.equal(rendered.length,expectedRows.length,'Incorrect fighters in '+id);
    rendered.forEach((match,i)=>{
      const fighter=expectedRows[i];
      assert.equal(match[1],fighter.id,'Incorrect fighter identity in '+id);
      if(fighter.memberId){
        const href=match[2].match(/href="([^"]+)"/)?.[1];
        assert(href,'Missing direct profile link for '+fighter.name);
        const url=new URL(href.replaceAll('&amp;','&'));
        assert.equal(url.origin,'https://members.mmamatlock.com');
        assert.equal(url.pathname,'/referee-report');
        assert.equal(url.searchParams.get('view'),'fighter');
        assert.equal(url.searchParams.get('id'),fighter.memberId);
      }else{
        assert.doesNotMatch(match[2],/href=/,'Unverified profile must not link to search or wrong fighter');
      }
    });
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
