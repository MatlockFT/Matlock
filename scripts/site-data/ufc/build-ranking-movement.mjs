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

function scopeRows(snapshot, slug, scope) {
  const division = scopeDivisions(snapshot, scope).find(d => d.slug === slug);
  return new Map((division?.ranked || []).map(f => [f.id,f]));
}

function buildMovement(snapshots, current, revision, history, now) {
  const compatibility = scopeCompatibility(current);
  for (const scope of ['ufc','global']) scopeDivisions(current,scope);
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
  let series = ordered.slice(Math.max(0, start - 1));
  const incompatible = series.findLastIndex(x => x.snapshot.version !== current.version || scopeCompatibility(x.snapshot) !== compatibility);
  if (incompatible >= 0) series = series.slice(incompatible + 1);
  const result = {asOf:current.asOf, revision, windowDays:7, scopes:{ufc:{}, global:{}}};
  if (series.length < 2) return result;
  for (const scope of ['ufc','global']) {
    for (const division of scopeDivisions(current,scope)) {
      const slug = division.slug;
      if (!scopeDivisions(series[0].snapshot,scope).some(d => d.slug === slug)) continue;
      const boards = series.map(x => scopeRows(x.snapshot, slug, scope));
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
        else reason += ' Standings updated; no new recorded bout in this period.';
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
  assert.match(r.scopes.global.welterweight.a.reason,/no new recorded bout/);
  assert.deepEqual(buildMovement(snapshots,c,'revision',h,Date.parse('2026-12-15T12:00:00Z')).scopes,{ufc:{},global:{}});
  const independent = (s,ufc,methodVersion='test-1') => ({...s,version:5,ufcDivisions:[{slug:'welterweight',ranked:ufc}],
    scopeProjection:{mode:'independent',generation:1,sourceSha256:'a'.repeat(64),methodVersion,cutoff:s.latestResultDate}});
  const first = independent(a,[row('b','UFC',1),row('a','UFC',2)]);
  const second = independent(b,[row('a','UFC',1),row('b','UFC',2,'2026-12-05')]);
  const independentSeries = [first,second].map(s => ({publishedAt:s.asOf+'T12:00:00Z',snapshot:s}));
  const explicit = buildMovement(independentSeries,second,'revision',h,Date.parse('2026-12-08T12:00:00Z'));
  assert.equal(explicit.scopes.ufc.welterweight.a.delta,1);
  assert.equal(explicit.scopes.global.welterweight.a.delta,-1);
  assert.deepEqual([...scopeRows(first,'welterweight','ufc').keys()],['b','a']);
  assert.deepEqual([...scopeRows(first,'welterweight','global').keys()],['a','b','c']);
  assert.deepEqual(buildMovement([...snapshots.slice(0,2),independentSeries[1]],second,'revision',h,Date.parse('2026-12-08T12:00:00Z')).scopes,{ufc:{},global:{}});
  const methodChange=independent(b,[row('a','UFC',1),row('b','UFC',2)],'test-2');
  assert.deepEqual(buildMovement([independentSeries[0],{publishedAt:b.asOf+'T12:00:00Z',snapshot:methodChange}],methodChange,'revision',h,Date.parse('2026-12-08T12:00:00Z')).scopes,{ufc:{},global:{}});
  assert.throws(()=>scopeDivisions({...c,version:5},'ufc'),/provenance/);
  assert.throws(()=>scopeDivisions(independent(a,[row('c','PFL',1)]),'ufc'),/Non-UFC/);
  assert.throws(()=>scopeDivisions(independent(a,[row('a','UFC',2)]),'ufc'),/identities\/order/);
  assert.throws(()=>scopeDivisions(independent(a,[row('a','UFC',1),row('a','UFC',2)]),'ufc'),/identities\/order/);
  console.log('Seven-day movement, explicit scope isolation, legacy compatibility, result attribution, expiration and method/schema boundary checks passed.');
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
