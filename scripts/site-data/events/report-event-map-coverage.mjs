import fs from 'node:fs/promises';
import assert from 'node:assert/strict';

const clean = v => String(v ?? '').trim();
const norm = v => clean(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const http = v => { try { return ['http:','https:'].includes(new URL(v).protocol); } catch { return false; } };
const list = (v, label) => { if (!Array.isArray(v)) throw new Error(label+' must be an array'); return v; };
const brief = e => ({id:e.id, title:e.title, date:e.date, promotion:e.promotion, location:e.location, source_key:e.source_key});
const percent = (n,d) => d ? Math.round(n/d*1000)/10 : null;
const canonical = v => { const n=norm(v); return ({'legacy fighting alliance':'lfa','cage fury fighting championships':'cffc','fighting alliance championship':'fac','fury fighting championship':'fury fc','ring of combat':'ring of combat'}[n] || n); };
const identity = e => [e.date,canonical(e.promotion),norm(e.title),norm(e.location)].join('|');

export function sourceHealth(source, log, retained) {
  const prefix=source.name+': ';
  const lines=log.replace(/\x1b\[[0-9;]*m/g,'').split(/\r?\n/).map(l=>l.slice(l.indexOf(prefix))).filter(l=>l.startsWith(prefix));
  const line=lines.at(-1) || '';
  const parsed=line.match(/:\s*(\d+) future (?:U\.S\. )?(?:MMA )?event\(s\)/i);
  const fallback=line.match(/preserving (\d+) existing (?:future )?event\(s\)/i);
  const status=fallback ? (/HTTP \d+/i.test(line) ? 'http_error' : /No future/i.test(line) ? 'empty_or_parser_failure' : 'fetch_or_parser_error') : parsed ? 'parsed' : 'not_observed';
  return {key:source.key,name:source.name,url:source.url,status,parsed_count:parsed&&!fallback?Number(parsed[1]):null,fallback_count:fallback?Number(fallback[1]):null,retained_count:retained,detail:line||null};
}

export function buildReport(regional,map,viewing,previous,log,asOf) {
  const events=list(regional.events,'regional.events').filter(e=>e.date>=asOf);
  const mapped=list(map.events,'map.events').filter(e=>e.map_dataset==='regional'&&e.date>=asOf);
  const mapIds=new Set(mapped.map(e=>e.id));
  const sourceIds=new Set(events.map(e=>e.id));
  const unmatched=events.filter(e=>!mapIds.has(e.id)).map(brief);
  const extra=mapped.filter(e=>!sourceIds.has(e.id)).map(brief);
  const currentIdentity=new Set(events.map(identity));
  const prior=list(previous.events,'previous.events').filter(e=>e.date>=asOf);
  const removed=prior.filter(e=>!sourceIds.has(e.id)&&!currentIdentity.has(identity(e))).map(brief);
  const sources=list(regional.sources,'regional.sources').map(s=>sourceHealth(s,log,events.filter(e=>e.source_key===s.key).length));
  const directKeys=new Set(['ring_of_combat','island_fights','fury','cffc','559','peak','lfa_official','cage_titans','fac_official','afc_alaska','caged_thunder','gladiator_challenge','tuff_n_uff','xfn_official','ruf_official','cfc_el_paso','cfc_southeast']);
  const directAliases=new Set(['ring of combat','island fights','fury fc','cffc','559 fights','peak fighting','lfa','cage titans','fac','alaska fighting championships','caged thunder','gladiator challenge','tuff n uff','xtreme fight night','ruf nation','combat fighting championship','cage fighting championships']);
  const groups=new Map();
  for(const e of events){const k=canonical(e.promotion);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(e);}
  const promotions=[...groups.entries()].map(([key,rows])=>({promotion:rows[0].promotion,events:rows.length,source_keys:[...new Set(rows.map(e=>e.source_key))].sort(),direct_schedule:rows.some(e=>directKeys.has(e.source_key))||directAliases.has(key)?'registered':'not_matched_to_registry'})).sort((a,b)=>a.promotion.localeCompare(b.promotion));
  const viewFor=e=>viewing[e.id]?.date===e.date?viewing[e.id]:{};
  const hasTime=e=>Boolean(/T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:\d{2})$/.test(clean(e.starts_at))&&Number.isFinite(Date.parse(e.starts_at)))||Array.isArray(viewFor(e).schedule)&&viewFor(e).schedule.some(x=>clean(x.time));
  const hasLink=e=>http(viewFor(e).url)&&Boolean(clean(viewFor(e).evidence));
  const missingTime=events.filter(e=>!hasTime(e)).map(brief);
  const missingLink=events.filter(e=>!hasLink(e)).map(brief);
  return {schema_version:1,as_of:asOf,scope:'upcoming U.S. regional dataset; generated map, not live browser',
    totals:{regional_events:events.length,generated_map_events:mapped.length,matched_map_events:events.length-unmatched.length,generated_map_coverage_pct:percent(events.length-unmatched.length,events.length),registered_sources:sources.length,promotion_groups:promotions.length,missing_start_or_session_time:missingTime.length,missing_evidence_backed_viewing_destination:missingLink.length},
    source_health:sources,promotions,missing_from_generated_map:unmatched,unexpected_generated_map_records:extra,previous_future_records_no_longer_present:removed,missing_time:missingTime,missing_viewing_destination:missingLink,
    limitations:['Generated map coverage is not external event recall. No external denominator is available in this run.','Source parsed counts precede merge/deduplication; retained counts reflect final primary attribution, not all source contributions.','Empty or parser failure does not distinguish legitimate empty schedules from broken extraction.','Promotion alias registry is partial. Unmatched promotions require review before asserting no direct monitoring.','Viewing destinations can be general provider pages; evidence-backed does not mean playback tested.','Removed future records can reflect cancellations, rescheduling, ID changes or merge changes; review before restoring.']};
}

function selfTest(){
  const e={id:'a',date:'2026-12-04',title:'Event 1',promotion:'Ring of Combat',source_key:'ring_of_combat',location:'Atlantic City, NJ'};
  const s={key:'ring_of_combat',name:'Ring of Combat official',url:'https://example.com'};
  assert.equal(sourceHealth(s,'2026-12-04 Ring of Combat official: 1 future event(s)',1).status,'parsed');
  assert.equal(sourceHealth(s,'Ring of Combat official: HTTP 404; preserving 1 existing future event(s)',1).status,'http_error');
  assert.equal(sourceHealth(s,'Ring of Combat official: No future MMA events parsed; preserving 0 existing future event(s)',0).status,'empty_or_parser_failure');
  assert.equal(sourceHealth(s,'',0).status,'not_observed');
  const r=buildReport({sources:[s],events:[e]},{events:[{...e,map_dataset:'regional'}]},{a:{date:e.date,url:'https://example.com',evidence:'https://example.com',schedule:[{time:'8 PM ET'}]}},{events:[e]},'','2026-12-04');
  assert.equal(r.totals.generated_map_coverage_pct,100);
  assert.equal(r.totals.missing_start_or_session_time,0);
  assert.equal(r.totals.missing_evidence_backed_viewing_destination,0);
  const missing=buildReport({sources:[s],events:[e]},{events:[]},{a:{date:'2026-12-05',url:'https://example.com',evidence:'x'}},{events:[e,{...e,id:'b',title:'Event 2'}]},'','2026-12-04');
  assert.equal(missing.missing_from_generated_map.length,1);
  assert.equal(missing.previous_future_records_no_longer_present.length,1);
  assert.equal(missing.totals.missing_evidence_backed_viewing_destination,1);
  console.log('Coverage audit self-tests passed');
}

if(process.argv.includes('--self-test')) selfTest();
else {
  const [logPath,previousPath,outPath]=process.argv.slice(2);
  if(!logPath||!previousPath||!outPath) throw new Error('Usage: report-event-map-coverage.mjs SOURCE_LOG PREVIOUS_JSON OUTPUT_JSON');
  const json=async p=>JSON.parse(await fs.readFile(p,'utf8'));
  const [regional,map,viewing,previous,log]=await Promise.all([json('_data/event_map_regional.json'),json('_data/event_map_us.json'),json('_data/event_map_viewing.json'),json(previousPath),fs.readFile(logPath,'utf8')]);
  const asOf=new Date(Date.now()-12*3600000).toISOString().slice(0,10);
  const report=buildReport(regional,map,viewing,previous,log,asOf);
  await fs.writeFile(outPath,JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report.totals));
}
