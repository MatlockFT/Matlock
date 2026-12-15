import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import {scopeCompatibility,scopeDivisions} from './ranking-scope.mjs';

const STANDINGS = '_data/ufc_division_rankings.json';
const CHANGES = '_data/ufc_division_rank_changes.json';
const HISTORY = 'assets/data/ufc-division-fight-history.json';
const OUTPUT = '_data/matlock_rank_movement.json';
const DAY = 86400000;
const WINDOW = 7 * DAY;
const dateLabel = value => new Intl.DateTimeFormat('en-US', {month:'short', day:'numeric', timeZone:'UTC'}).format(new Date(value));

function scopeBoards(snapshot, scope) {
  return new Map(scopeDivisions(snapshot,scope).map(d=>[d.slug,new Map(d.ranked.map(f=>[f.id,f]))]));
}

function buildMovement(snapshots, current, revision, history, now) {
  const cutoff = now - WINDOW;
  // Use the last snapshot before the window, plus subsequent publications.
  // Never compare different schema/coverage generations.
  const ordered = snapshots.filter(x => Date.parse(x.publishedAt) <= now)
    .sort((a,b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt));
  if (!ordered.length || JSON.stringify(ordered.at(-1).snapshot) !== JSON.stringify(current)) {
    throw new Error('Historical snapshots do not end at the checked-out standings');
  }
  let start = ordered.findIndex(x => Date.parse(x.publishedAt) >= cutoff);
  if (start < 0) start = ordered.length;
  const window=ordered.slice(Math.max(0,start-1));
  const result = {asOf:current.asOf, revision, windowDays:7, scopes:{ufc:{}, global:{}}};
  for (const scope of ['ufc','global']) {
    const compatibility=scopeCompatibility(current,scope);
    // Known pre-v4 formats are historical method boundaries, not inputs to
    // the current scope parser. Unknown or malformed current-format data
    // must still fail rather than silently resetting movement.
    const incompatible=window.findLastIndex(x=>[1,2,3].includes(x.snapshot.version) ||
      scopeCompatibility(x.snapshot,scope)!==compatibility);
    const series=window.slice(incompatible+1);
    // Check every eligible projection once, including a new method's first publication.
    const boardsByDate=series.map(x=>scopeBoards(x.snapshot,scope));
    if(series.length<2)continue;
    for (const slug of boardsByDate.at(-1).keys()) {
      if (!boardsByDate[0].has(slug)) continue;
      const boards=boardsByDate.map(day=>day.get(slug)??new Map());
      const before = boards[0], after = boards.at(-1);
      const changes = {};
      for (const [id, fighter] of after) {
        const old = before.get(id);
        const delta = old ? old.rank - fighter.rank : 'new';
        if (delta === 0) continue;
        let changedOn;
        for (let i = 1; i < boards.length; i++) {
          if (boards[i-1].get(id)?.rank !== boards[i].get(id)?.rank) changedOn = series[i].publishedAt;
        }
        if (!changedOn || Date.parse(changedOn) < cutoff) continue;
        const amount = Math.abs(delta);
        let reason = delta === 'new' ? 'New to these rankings at #' + fighter.rank + '.'
          : 'Moved ' + (delta > 0 ? 'up ' : 'down ') + amount + ' spot' + (amount === 1 ? '' : 's') +
            ' (#' + old.rank + ' to #' + fighter.rank + ').';
        // Describe verified new results, never assert a causal explanation the original model did not provide.
        const previousBout = old?.lastBout || series[0].snapshot.latestResultDate || '';
        const bout = (history.fighters[id] || []).find(b => b.date === fighter.lastBout && b.date > previousBout);
        if (bout && bout.opponent && bout.result === 'W') reason += ' Defeated ' + bout.opponent + ' on ' + dateLabel(bout.date) + '.';
        else if (bout && bout.opponent && bout.result === 'L') reason += ' Lost to ' + bout.opponent + ' on ' + dateLabel(bout.date) + '.';
        else if (bout && bout.opponent && bout.result === 'D') reason += ' Drew with ' + bout.opponent + ' on ' + dateLabel(bout.date) + '.';
        else if (bout && bout.opponent && bout.result === 'NC') reason += ' No contest with ' + bout.opponent + ' on ' + dateLabel(bout.date) + '.';
        else reason += ' No new recorded bout in this division during the period.';
        changes[id] = {delta, changedOn, reason};
      }
      if (Object.keys(changes).length) result.scopes[scope][slug] = changes;
    }
  }
  return result;
}

function selfTest() {
  const row = (id, promotion, rank, lastBout='2026-11-21') => ({id,promotion,rank,lastBout});
  const snapshot = (asOf, rows, version=4) => ({asOf,version,latestResultDate:asOf,divisions:[{slug:'welterweight',ranked:rows}]});
  const a = snapshot('2026-12-04',[row('a','UFC',1),row('b','UFC',2),row('c','PFL',3)]);
  const b = snapshot('2026-12-06',[row('b','UFC',1,'2026-12-05'),row('a','UFC',2),row('c','PFL',3)]);
  const c = snapshot('2026-12-07',[row('x','OKTAGON',1),row('b','UFC',2,'2026-12-05'),row('a','UFC',3),row('c','PFL',4)]);
  const h = {fighters:{b:[{date:'2026-12-05',opponent:'Opponent',result:'W'}]}};
  const snapshots = [a,b,c].map(s => ({publishedAt:s.asOf+'T12:00:00Z',snapshot:s}));
  const r = buildMovement(snapshots,c,'revision',h,Date.parse('2026-12-08T12:00:00Z'));
  assert.equal(r.scopes.ufc.welterweight.b.delta,1);
  assert.equal(r.scopes.ufc.welterweight.b.changedOn,'2026-12-06T12:00:00Z');
  assert.match(r.scopes.ufc.welterweight.b.reason,/Defeated Opponent on Dec 5/);
  assert.equal(r.scopes.global.welterweight.b,undefined);
  assert.equal(r.scopes.global.welterweight.x.delta,'new');
  assert.equal(r.scopes.ufc.welterweight.x,undefined);
  assert.match(r.scopes.global.welterweight.a.reason,/No new recorded bout in this division/);
  assert.deepEqual(buildMovement(snapshots,c,'revision',h,Date.parse('2026-12-15T12:00:00Z')).scopes,{ufc:{},global:{}});
  const phased=(s,rows,methodVersion='test-v1')=>({...s,version:5,ufcDivisions:[{slug:'welterweight',ranked:rows,unranked:[]}],
    scopeProjection:{mode:'ufc-first',globalMode:'legacy',generation:1,sourceSha256:'a'.repeat(64),
      methodVersion,cutoff:s.latestResultDate,resultsBlob:'b'.repeat(40),rosterBlob:'c'.repeat(40),
      coverage:{ranked:2,priorRanked:2,held:0,originalUnranked:0}}});
  const first=phased(c,[row('a','UFC',1),row('b','UFC',2,'2026-12-05')]);
  const rollout=buildMovement([...snapshots.slice(0,2),{publishedAt:c.asOf+'T12:00:00Z',snapshot:first}],first,'revision',h,Date.parse('2026-12-08T12:00:00Z'));
  assert.deepEqual(rollout.scopes.ufc,{},'No artificial UFC movement across method change');
  assert.equal(rollout.scopes.global.welterweight.x.delta,'new','Retain Global movement at UFC launch');
  const oldSchema={...a,version:3};
  const older=[{publishedAt:'2026-12-03T12:00:00Z',snapshot:oldSchema},...snapshots.slice(0,2),
    {publishedAt:c.asOf+'T12:00:00Z',snapshot:first}];
  assert.deepEqual(buildMovement(older,first,'revision',h,Date.parse('2026-12-08T12:00:00Z')),rollout,
    'Pre-v4 history is a boundary, not a current-format validation error');
  const malformed={...first,scopeProjection:null};
  assert.throws(()=>buildMovement([{publishedAt:'2026-12-06T12:00:00Z',snapshot:malformed},
    {publishedAt:c.asOf+'T12:00:00Z',snapshot:first}],first,'revision',h,Date.parse('2026-12-08T12:00:00Z')),/provenance/);
  assert.throws(()=>buildMovement([{publishedAt:c.asOf+'T12:00:00Z',snapshot:malformed}],malformed,
    'revision',h,Date.parse('2026-12-08T12:00:00Z')),/provenance/);
  const next=phased({...c,asOf:'2026-12-08'},[row('b','UFC',1,'2026-12-05'),row('a','UFC',2)]);
  const published=[{publishedAt:c.asOf+'T12:00:00Z',snapshot:first},{publishedAt:next.asOf+'T12:00:00Z',snapshot:next}];
  assert.equal(buildMovement(published,next,'revision',h,Date.parse('2026-12-08T15:00:00Z')).scopes.ufc.welterweight.b.delta,1);
  // The same fighter may have different positions and movement in two divisions.
  const multi=(asOf,rows)=>{
    const s=phased(snapshot(asOf,rows),rows,'test-v2');
    s.scopeProjection.globalMethodVersion='global-test-v1';
    s.scopeProjection.coverage.ranked=s.scopeProjection.coverage.priorRanked=4;
    const second={slug:'lightweight',ranked:[row('a','UFC',1),{...row('b','UFC',2),status:'Provisional',record:'1-0-0'}]};
    s.divisions.push(second);
    s.ufcDivisions.push(second);
    return s;
  };
  const launch=multi('2026-12-09',[row('a','UFC',1),row('b','UFC',2)]);
  const followup=multi('2026-12-10',[row('b','UFC',1),row('a','UFC',2)]);
  const movementAt=s=>{
    published.push({publishedAt:s.asOf+'T12:00:00Z',snapshot:s});
    return buildMovement(published,s,'revision',h,Date.parse(s.asOf+'T15:00:00Z')).scopes;
  };
  assert.deepEqual(movementAt(launch),{ufc:{},global:{}},'Both scope methods changed');
  for(const scope of Object.values(movementAt(followup))){
    assert.equal(scope.welterweight.b.delta,1);
    assert.equal(scope.lightweight,undefined,'No spillover between divisions');
  }
  const globalOnly=multi('2026-12-11',[row('a','UFC',1),row('b','UFC',2)]);
  globalOnly.scopeProjection.globalMethodVersion='global-test-v2';
  assert.notEqual(scopeCompatibility(globalOnly,'global'),scopeCompatibility(followup,'global'));
  assert.equal(scopeCompatibility(globalOnly,'ufc'),scopeCompatibility(followup,'ufc'));
  globalOnly.scopeProjection.globalMethodVersion=' ';
  assert.throws(()=>scopeCompatibility(globalOnly,'global'),/provenance/);
  const shared=(date,top,bottom,method='shared-division-v1')=>{
    const global=snapshot(date,[row(top,'UFC',1),row('c','PFL',2),row(bottom,'UFC',3)]);
    const s=phased(global,[row(top,'UFC',1),row(bottom,'UFC',2)],'shared-ufc-filter-v1');
    s.scopeProjection.globalMethodVersion=method;
    s.divisions[0].unranked=[{id:'y',promotion:'UFC'},{id:'z',promotion:'PFL'},{id:'w',promotion:'UFC'}];
    s.ufcDivisions[0].unranked=[{id:'y',promotion:'UFC'},{id:'w',promotion:'UFC'}];
    s.scopeProjection.coverage.originalUnranked=2;
    return s;
  };
  const initial=shared('2026-12-11','a','b');
  assert.deepEqual(movementAt(initial),{ufc:{},global:{}},'Independent to shared resets both views');
  const swapped=structuredClone(initial);
  swapped.ufcDivisions[0].ranked=[row('b','UFC',1),row('a','UFC',2)];
  assert.throws(()=>buildMovement([{publishedAt:swapped.asOf,snapshot:swapped}],swapped,'revision',h,
    Date.parse(swapped.asOf)),/exactly filter/,'Even the first shared snapshot must preserve Global order');
  const altered=structuredClone(initial);
  altered.ufcDivisions[0].unranked.reverse();
  assert.throws(()=>scopeDivisions(altered,'ufc'),/exactly filter/);
  altered.ufcDivisions[0].unranked.reverse();
  altered.ufcDivisions[0].ranked[1].rank=3;
  assert.throws(()=>scopeDivisions(altered,'ufc'),/exactly filter/);
  altered.ufcDivisions[0].ranked[1]={...row('b','UFC',2),bmf:true};
  assert.throws(()=>scopeDivisions(altered,'ufc'),/exactly filter/);
  const changes=movementAt(shared('2026-12-12','b','a'));
  assert.equal(changes.global.welterweight.b.delta,2);
  assert.equal(changes.ufc.welterweight.b.delta,1);
  const revision=shared('2026-12-13','a','b','shared-division-v2');
  assert.deepEqual(movementAt(revision),{ufc:{},global:{}},'Global method change resets shared UFC movement too');
  const filterOnly=shared('2026-12-14','b','a','shared-division-v2');
  filterOnly.scopeProjection.methodVersion='shared-ufc-filter-v2';
  const afterFilter=movementAt(filterOnly);
  assert.deepEqual(afterFilter.ufc,{});
  assert.equal(afterFilter.global.welterweight.b.delta,2,'Filter changes preserve same-method Global movement');
  assert.throws(()=>scopeDivisions({...c,version:5},'ufc'),/provenance/);
  assert.throws(()=>scopeDivisions(phased(c,[row('a','UFC',1),row('c','PFL',2)]),'ufc'),/Non-UFC/);
  assert.throws(()=>scopeDivisions(phased(c,[row('a','UFC',2),row('b','UFC',3)]),'ufc'),/identities\/order/);
  assert.throws(()=>scopeDivisions(phased(c,[row('a','UFC',1),row('a','UFC',2)]),'ufc'),/identities\/order/);
  console.log('Shared UFC filtering, seven-day movement, division and scope isolation, method boundaries, attribution and expiration checks passed.');
}

function readJSON(path) { return JSON.parse(fs.readFileSync(path,'utf8')); }
function ghJSON(args) {
  return JSON.parse(execFileSync('gh',['api',...args],{encoding:'utf8',maxBuffer:16*1024*1024}));
}
function main() {
  const current=readJSON(STANDINGS), changes=readJSON(CHANGES), history=readJSON(HISTORY);
  if (history.asOf !== current.asOf || history.latestResultDate !== (current.recordResultsThrough || current.latestResultDate) || !history.fighters) {
    throw new Error('Fight history and standings snapshots do not match');
  }
  const repo=process.env.GITHUB_REPOSITORY;
  if (!repo) throw new Error('GITHUB_REPOSITORY required');
  const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
  const now=Date.now(), cutoff=new Date(now-WINDOW).toISOString();
  const recent=ghJSON(['--method','GET','repos/'+repo+'/commits','-f','path='+STANDINGS,'-f','sha='+head,'-f','since='+cutoff,'-f','per_page=100']);
  const previous=ghJSON(['--method','GET','repos/'+repo+'/commits','-f','path='+STANDINGS,'-f','sha='+head,'-f','until='+cutoff,'-f','per_page=1']);
  if (recent.length === 100) throw new Error('More than 100 standings publications in movement window; pagination required');
  const seen=new Set(), snapshots=[];
  // Reverse GitHub newest-first order to preserve chronology for same-second commits.
  for (const c of [...recent,...previous].reverse()) {
    if(seen.has(c.sha)) continue;
    seen.add(c.sha);
    const snapshot=ghJSON(['--method','GET','-H','Accept: application/vnd.github.raw+json','repos/'+repo+'/contents/'+STANDINGS,'-f','ref='+c.sha]);
    snapshots.push({publishedAt:c.commit.committer.date,snapshot});
  }
  const projection=buildMovement(snapshots,current,changes.revision,history,now);
  fs.writeFileSync(OUTPUT,JSON.stringify(projection)+'\n');
  console.log('Built scoped movement from '+snapshots.length+' published standings snapshots; no ranking data changed.');
}
if (process.argv.includes('--self-test')) selfTest();
else main();
