import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {scopeDivisions} from '../site-data/ufc/ranking-scope.mjs';

const root=process.argv[2] || '_site';
const html=fs.readFileSync(root+'/rankings/index.html','utf8');
const redirect=fs.readFileSync(root+'/ufc-rankings/index.html','utf8');
const standings=JSON.parse(fs.readFileSync('_data/ufc_division_rankings.json','utf8'));
// Validate the materialized shared filter before checking the rendered order.
const boards={global:scopeDivisions(standings,'global'),ufc:scopeDivisions(standings,'ufc')};
const bmfHolder=standings.divisions.flatMap(d=>[...d.ranked,...(d.unranked||[])]).find(f=>f.bmf===true)?.id;
const titleBytes=fs.readFileSync('_data/ufc_titleholders.json');
const titleholders=JSON.parse(titleBytes);
if(standings.version===5&&standings.scopeProjection.mode==='ufc-first'){
  const blob=createHash('sha1').update('blob '+titleBytes.length+'\0').update(titleBytes).digest('hex');
  assert.equal(standings.scopeProjection.titleholdersBlob,blob,'Ranking candidate must use current titleholder registry');
}
const movement=JSON.parse(fs.readFileSync('_data/matlock_rank_movement.json','utf8'));
assert.match(redirect,/\/rankings\//,'Old URL must redirect to the new one');
assert.match(html,/data-ranking-scope-button="ufc" aria-pressed="false"/);
assert.match(html,/data-ranking-scope-button="global" aria-pressed="true"/);
const hero=html.match(/<header class="division-rankings__hero">[\s\S]*?<\/header>/)?.[0];
assert(hero,'Missing rankings header');
assert.equal((hero.match(/<p>/g)||[]).length,1,'Keep the original single date line');
assert(hero.includes('<p>Rankings through <time datetime="'+standings.latestResultDate+'">'));
assert.doesNotMatch(hero,/Latest results|data-ranking-results|division-rankings__coverage/i);
assert.doesNotMatch(html,/division-rankings__(?:legend|method)\b|How the rankings work/i);
assert.doesNotMatch(html,/UFC · RIZIN · PFL\/MVP/);
if(standings.version===5&&standings.scopeProjection.mode==='ufc-first'){
  assert.doesNotMatch(html,/class="division-rankings__scope-note"|awaiting qualification or inactive/);
  for(const d of standings.divisions){
    const u=boards.ufc.find(x=>x.slug===d.slug);
    assert(u,'Missing projected division');
    const original=[...d.ranked,...(d.unranked||[])].filter(f=>f.promotion==='UFC');
    const projected=[...u.ranked,...(u.unranked||[])];
    assert.deepEqual(projected.map(f=>f.id).sort(),original.map(f=>f.id).sort(),'UFC roster lost or duplicated');
    const byId=new Map(original.map(f=>[f.id,f]));
    for(const f of projected){
      const old=byId.get(f.id);
      assert.equal(f.name,old.name);assert.equal(f.record,old.record);assert.equal(f.lastBout,old.lastBout);
      if(old.memberId)assert.equal(f.memberId,old.memberId);
      if(f.rank===undefined&&old.rank!==undefined)assert(f.status,'Missing qualification status');
    }
  }
}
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
  for (const d of boards[scope]) {
    const ranked=d.ranked, unranked=d.unranked||[];
    const champions=Object.entries(titleholders.divisions[d.slug]||{}).filter(([,status])=>status==='champion').map(([id])=>id);
    assert(champions.length<=1,'Conflicting undisputed champions '+d.slug);
    if(champions.length){
      assert.equal(ranked[0]?.id,champions[0],scope+' undisputed champion must occupy #1 in '+d.slug);
      assert.equal(ranked[0]?.promotion,'UFC');
      assert(!unranked.some(f=>f.id===champions[0]),'Champion is also unranked');
    }
    if (!ranked.length && !unranked.length) continue;
    expected++;
    const id=(scope==='global'?'global-':'')+d.slug;
    const section=sections.find(m=>m[1]===id)?.[0];
    assert(section,'Missing '+id);
    const disclosures=[...section.matchAll(/<details id="([^"]+)"/g)].map(m=>m[1]);
    const expectedDisclosures=[];
    if(ranked.length>10) expectedDisclosures.push(id+'-more');
    if(unranked.length) expectedDisclosures.push(id+'-unranked');
    assert.deepEqual(disclosures,expectedDisclosures,'Unexpected or inaccessible standings controls in '+id);
    assert.equal([...section.matchAll(/>Last bout<\/th>/g)].length,[...section.matchAll(/<table>/g)].length,'Division date label in '+id);
    if(champions.length){
      const leader=section.match(/<div class="division-rankings__leader">[\s\S]*?data-fight-preview-trigger="([^"]+)"/);
      assert.equal(leader?.[1],champions[0],'Rendered leader must be champion '+id);
      assert.match(section,/<span class="division-rankings__lead-rank"><span class="division-rankings__sr">Rank <\/span>01<\/span>/);
    }
    const ranks=[...section.matchAll(/class="division-rankings__rank">\s*(\d+)\s*<\/td>/g)].map(m=>Number(m[1]));
    assert.deepEqual(ranks,ranked.slice(1).map((_,i)=>i+2),'Noncontiguous ranks in '+id);
    const expectedRows=[...ranked,...unranked];
    const rendered=[...section.matchAll(/data-fight-preview-trigger="([^"]+)">([\s\S]*?)<button\b[^>]*\bdata-fight-preview-button\b/g)];
    assert.equal(rendered.length,expectedRows.length,'Incorrect fighters in '+id);
    rendered.forEach((match,i)=>{
      const fighter=expectedRows[i];
      assert.equal(match[1],fighter.id,'Incorrect fighter identity in '+id);
      const label=fighter.id+' in '+id;
      const bmf=fighter.id===bmfHolder&&fighter.promotion==='UFC';
      assert.equal(fighter.bmf??false,bmf,'Inconsistent BMF holder '+label);
      assert.equal((match[2].match(/\bdivision-rankings__belt--bmf\b/g)||[]).length,Number(bmf),'BMF badge '+label);
      const provisional=i<ranked.length&&fighter.status==='Provisional';
      if(i<ranked.length&&standings.scopeProjection?.globalMethodVersion){
        assert.match(fighter.record,/^\d+-\d+-\d+$/,'Invalid division record '+label);
        const bouts=fighter.record.split('-').reduce((n,x)=>n+Number(x),0);
        const champion=fighter.id===champions[0];
        assert(champion||bouts>0,'Ranked without a scored division result '+label);
        assert.equal(provisional,!champion&&bouts===1,'Incorrect provisional status '+label);
      }
      assert.equal((match[2].match(/\bdivision-rankings__provisional\b/g)||[]).length,Number(provisional),'Provisional badge '+label);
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
console.log('Verified rankings route, redirect, both scopes, rank positions, champions, BMF and provisional badges, fighter counts and movement markers.');
