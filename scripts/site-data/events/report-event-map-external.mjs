import { eventIdentityMatch } from './event-map-identity.mjs';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { loadSherdog } from './update-event-map-regional-more.mjs';
import { normalizeState } from './event-location-utils.mjs';

const clean=v=>String(v??'').replace(/\s+/g,' ').trim();
const norm=v=>clean(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const aliases={'legacy fighting alliance':'lfa','cage fury fighting championships':'cffc','fighting alliance championship':'fac','ring of combat':'roc','dynasty combat sports':'dcs','fury fighting championship':'fury fc'};
const promotion=v=>{const n=norm(v);return aliases[n]||n;};
const grappling=e=>/^CFFC\s*[:–—-]?\s*BJJ\b/i.test(e.title||'');
const major=e=>/^(?:UFC|PFL|Professional Fighters League|ONE Championship|Bellator|BKFC)\b/i.test(e.title||'');
const brief=e=>({id:e.id||null,title:e.title,date:e.date,location:e.location,url:e.official_url||e.url||null});
function classify(row,map){
  if(grappling(row)||major(row))return {status:'excluded_scope',source:brief(row),matches:[]};
  const sameDay=map.filter(e=>e.date===row.date);
  const exact=sameDay.filter(e=>norm(e.title)===norm(row.title)&&norm(e.location)===norm(row.location));
  if(exact.length===1)return {status:'matched_exact',source:brief(row),matches:exact.map(brief)};
  const aliases=sameDay.filter(e=>eventIdentityMatch(e,row)==='numbered_alias');
  if(!exact.length&&aliases.length===1)return {status:'matched_numbered_alias',source:brief(row),matches:aliases.map(brief)};
  const samePlace=sameDay.filter(e=>norm(e.location)===norm(row.location));
  const plausible=sameDay.filter(e=>promotion(row.promotion)&&promotion(e.promotion)===promotion(row.promotion));
  const review=[...new Map([...exact,...samePlace,...plausible].map(e=>[e.id,e])).values()];
  return {status:review.length?'review_possible_match':'unmatched_candidate',source:brief(row),matches:review.map(brief)};
}
export function compare(rows,map,from,to){
  const inWindow=rows.filter(e=>e.date>=from&&e.date<=to);
  const dedup=[...new Map(inWindow.map(e=>[e.official_url||e.url||[e.date,norm(e.title),norm(e.location)].join('|'),e])).values()];
  const results=dedup.map(e=>classify(e,map));
  const counts={matched_exact:0,matched_numbered_alias:0,review_possible_match:0,unmatched_candidate:0,excluded_scope:0};
  for(const e of results)counts[e.status]++;
  return {observed:results.length,counts,results};
}
function isoDate(v){
  const s=clean(v);
  const iso=s.match(/\b(20\d{2}-\d{2}-\d{2})\b/)?.[1];
  if(iso&&Number.isFinite(Date.parse(iso))&&new Date(iso).toISOString().slice(0,10)===iso)return iso;
  const match=s.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},?\s+20\d{2}\b/i);
  if(!match)return '';
  const timestamp=Date.parse(match[0]+' UTC');return Number.isFinite(timestamp)?new Date(timestamp).toISOString().slice(0,10):'';
}
function parseTapologyCard(card){
  const date=isoDate(card.date)||isoDate(card.text);
  // Only accept explicit MMA and explicit US country/region evidence. Unknown
  // cards remain diagnostics and are not counted as missing events.
  const mma=/\b(?:MMA|mixed martial arts)\b/i.test(card.sport||card.text);
  const wrong=/\b(?:kickboxing|boxing|muay thai|grappling|jiu.jitsu)\b/i.test(card.sport||'');
  let location='';
  for(const line of card.text.split(/\r?\n/)){
    const m=clean(line).match(/^([A-Za-z][A-Za-z .'-]{1,60}),\s*([A-Za-z ]{2,30})(?:,\s*(?:United States|USA|US))?$/i);
    if(m&&normalizeState(m[2])){location=clean(m[1])+', '+normalizeState(m[2]);break;}
  }
  if(!date||!mma||wrong||!location||!clean(card.title))return null;
  return {title:clean(card.title),date,location,official_url:card.url,promotion:''};
}
async function tapology(){
  const url='https://www.tapology.com/fightcenter';
  const {chromium}=await import('playwright');
  const browser=await chromium.launch({headless:true});
  try{
    const page=await browser.newPage();
    const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:20000});
    if(!response?.ok())throw Error('HTTP '+response?.status());
    // Public first page only. No authentication, bypass, or unverified pagination.
    const cards=await page.locator('a[href*="/fightcenter/events/"]').evaluateAll(links=>links.map(a=>{
      const url=a.href.split('?')[0].replace(/\/$/,'');
      let node=a,chosen=a;
      for(let i=0;i<6&&node.parentElement;i++){
        node=node.parentElement;
        const targets=new Set([...node.querySelectorAll('a[href*="/fightcenter/events/"]')].map(x=>x.href.split('?')[0].replace(/\/$/,'')));
        if(targets.size>1||node.innerText.length>3000)break;
        chosen=node;
      }
      return {url,title:a.innerText.trim(),text:chosen.innerText,date:chosen.querySelector('time')?.getAttribute('datetime')||'',sport:chosen.querySelector('[data-sport]')?.getAttribute('data-sport')||''};
    }));
    const unique=[...new Map(cards.filter(c=>c.title&&/^https:\/\/(?:www\.)?tapology\.com\/fightcenter\/events\//i.test(c.url)).map(c=>[c.url,c])).values()];
    const parsed=unique.map(c=>({card:c,row:parseTapologyCard(c)}));
    return {status:parsed.some(x=>x.row)?'partial_first_page':'no_verified_rows',url,observed_links:unique.length,rows:parsed.map(x=>x.row).filter(Boolean),unresolved:parsed.filter(x=>!x.row).map(({card})=>({url:card.url,title:card.title,text:card.text.slice(0,500)}))};
  }finally{await browser.close();}
}
function selfTest(){
  const row={id:'x',title:'559 Fights 131',promotion:'559 Fights',date:'2027-02-07',location:'Porterville, CA',official_url:'https://example.com/1'};
  assert.equal(classify(row,[row]).status,'matched_exact');
  assert.equal(classify(row,[{...row,title:'Different promotion 131',promotion:'Other'}]).status,'review_possible_match');
  assert.equal(classify(row,[{...row,date:'2027-02-08'}]).status,'unmatched_candidate');
  assert.equal(classify({...row,title:'CFFC: BJJ 18'},[]).status,'excluded_scope');
  assert.equal(compare([row,row],[row],'2027-02-01','2027-02-28').observed,1);
  assert.equal(parseTapologyCard({title:'Test MMA',text:'MMA\nPorterville, California, United States',date:'2027-02-07',url:'x'}).location,'Porterville, CA');
  assert.equal(parseTapologyCard({title:'Unknown sport',text:'Porterville, CA',date:'2027-02-07',url:'x'}),null);
  console.log('External calendar comparison fixtures passed');
}
if(process.argv.includes('--self-test'))selfTest();
else{
  const output=process.argv[2]||'/tmp/event-map-external-audit.json';
  const from=new Date(Date.now()-12*3600000).toISOString().slice(0,10);
  const to=new Date(Date.parse(from+'T00:00:00Z')+30*86400000).toISOString().slice(0,10);
  const map=JSON.parse(await fs.readFile('_data/event_map_us.json','utf8')).events.filter(e=>e.map_dataset==='regional');
  const sources=[];
  try{const rows=await loadSherdog();sources.push({source:'Sherdog',status:rows.length?'parsed_listing':'no_verified_rows',url:'https://www.sherdog.com/events',raw_parsed_count:rows.length,...compare(rows,map,from,to)});}
  catch(error){sources.push({source:'Sherdog',status:'unavailable',error:error.message,observed:null,counts:null});}
  try{const t=await tapology();sources.push({source:'Tapology',status:t.status,url:t.url,observed_links:t.observed_links,unresolved:t.unresolved,...compare(t.rows,map,from,to)});}
  catch(error){sources.push({source:'Tapology',status:'unavailable',error:error.message,observed:null,counts:null});}
  const report={schema_version:1,from,to,scope:'U.S. regional MMA, source-observed comparison only',regional_map_events_in_window:map.filter(e=>e.date>=from&&e.date<=to).length,sources,limitations:['No completeness percentage: sources may be partial or inaccessible.','Unmatched candidates are not confirmed missing events. Review against official schedules.','Exact or explicit numbered promotion aliases require matching date and city/state; other potential matches require review.','Tapology currently probes the public first page only; unclassified cards remain diagnostics.','Sherdog extraction uses existing U.S. parser; pre-merge records are compared independently.'],auto_import:false};
  await fs.writeFile(output,JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({from,to,sources:sources.map(({source,status,observed,counts,error})=>({source,status,observed,counts,error}))}));
}
