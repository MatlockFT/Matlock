import fs from 'node:fs/promises';
import { parseSherdogCareerProfile } from '../../_netlify-auth/netlify/functions/_writer-career-fallback.mjs';
import { calculateOpponentQuality } from './opponent-quality.mjs';
import createWriterComparisonGraphics from '../../_writer/comparison-graphics.js';

const comparisonGraphics = createWriterComparisonGraphics(escapeHtml);

const POST_PATH_INPUT = String(process.env.WRITER_STRENGTH_POST || '').trim();
const CACHE_PATH = 'assets/data/writer-opponent-strength.json';
const WRITER_PATH = 'assets/data/writer-fighters.json';
const UA = 'Mozilla/5.0 (compatible; MMAMatlockOpponentStrength/1.0; +https://mmamatlock.com/write/)';
const MAX_RECORD_AGE_MS = 6 * 86400000;
const SHERDOG_EVENT_URL_INPUT = String(process.env.SHERDOG_EVENT_URL || '').trim();
const SHERDOG_UPCOMING_URL = 'https://www.sherdog.com/organizations/Ultimate-Fighting-Championship-UFC-2/upcoming-events/0';
const HISTORY_ALIASES = new Map([
  ['benardo sopaj','Bernardo Sopai'],
  ['ateba gautier','Ateba Abega Gautier'],
  ['khaos williams','Kalinn Williams'],
  ['bobby green','King Green'],
  ['ramazan temirov','Ramazonbek Temirov'],
  ['cam rowston','Cameron Rowston'],
  ['bia mesquita','Beatriz Mesquita'],
  ['nina milosevic','Nina Nikolija Milosevic'],
  ['ollie schmid','Oliver Schmid'],
  ['jose delano','Jose Mauro Delano'],
  ['seokhyeon ko','Seok Hyeon Ko'],
  ['jose souza','Jose Henrique Souza']
]);

// Profile hints are verified against the fighter's name, complete pro history and
// article record before use. The event card itself is not a reliable directory:
// cancelled fights disappear and fighters can be listed under different names.
const SHERDOG_PROFILE_HINTS = new Map([
  ['bia mesquita','https://www.sherdog.com/fighter/Beatriz-Mesquita-451242'],
  ['jefferson nascimento','https://www.sherdog.com/fighter/Jefferson-Nascimento-348445'],
  ['nina milosevic','https://www.sherdog.com/fighter/Nina-Nikolija-Milosevic-399822'],
  ['ollie schmid','https://www.sherdog.com/fighter/Oliver-Schmid-326999'],
  ['jose delano','https://www.sherdog.com/fighter/Jose-Mauro-Delano-177407'],
  ['seokhyeon ko','https://www.sherdog.com/fighter/Seok-Hyeon-Ko-275977'],
  ['jose souza','https://www.sherdog.com/fighter/Jose-Henrique-Souza-362437']
]);

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function normalize(value) {
  return String(value || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .toLowerCase().replace(/['’]/g,'')
    .replace(/\b(jr|sr|ii|iii|iv)\b/g,' ')
    .replace(/[^a-z0-9]+/g,' ').trim();
}

function dataKey(value) {
  return normalize(value).replace(/\s+/g,'');
}

function slugify(value) {
  return normalize(value).replace(/\s+/g,'-');
}

function editDistance(a,b) {
  const left=String(a||''), right=String(b||'');
  const row=Array.from({length:right.length+1},(_,i)=>i);
  for(let i=1;i<=left.length;i++){
    let prev=row[0]; row[0]=i;
    for(let j=1;j<=right.length;j++){
      const hold=row[j];
      row[j]=Math.min(row[j]+1,row[j-1]+1,prev+(left[i-1]===right[j-1]?0:1));
      prev=hold;
    }
  }
  return row[right.length];
}

function likelySameName(a,b) {
  const left=normalize(a), right=normalize(b);
  if(!left||!right) return false;
  if(left===right) return true;
  const lt=left.split(' '), rt=right.split(' ');
  if(lt.length===rt.length && [...lt].sort().join(' ')===[...rt].sort().join(' ')) return true;
  if(lt.length!==rt.length || lt.length<2) return false;
  return lt.every((token,index)=>token.length>=4 && rt[index].length>=4 && editDistance(token,rt[index])<=1);
}

function parseRecord(value) {
  const m=String(value||'').match(/\b(\d+)\s*-\s*(\d+)(?:\s*-\s*(\d+))?/);
  return m ? {wins:Number(m[1]),losses:Number(m[2]),draws:Number(m[3]||0)} : null;
}

function decode(value) {
  return String(value||'')
    .replace(/&#x([0-9a-f]+);/gi,(_,hex)=>String.fromCodePoint(parseInt(hex,16)))
    .replace(/&#(\d+);/g,(_,dec)=>String.fromCodePoint(Number(dec)))
    .replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&')
    .replace(/&quot;/gi,'"').replace(/&#0?39;|&apos;/gi,"'")
    .replace(/&lt;/gi,'<').replace(/&gt;/gi,'>');
}

function text(value) {
  return decode(String(value||'').replace(/<script\b[\s\S]*?<\/script>/gi,' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi,' ')
    .replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim();
}

async function fetchText(url,{attempts=2,timeout=9000}={}) {
  let lastError;
  for(let attempt=0;attempt<attempts;attempt++){
    try {
      const response=await fetch(url,{
        redirect:'follow',
        signal:AbortSignal.timeout(timeout),
        headers:{'user-agent':UA,accept:'text/html,application/xhtml+xml,*/*;q=0.8'}
      });
      if(response.ok) return await response.text();
      const error=new Error('HTTP '+response.status+' '+url);
      error.status=response.status;
      if(response.status===404) throw error;
      lastError=error;
    } catch(error) {
      if(error?.status===404) throw error;
      lastError=error;
    }
    if(attempt<attempts-1) await sleep(300*(attempt+1));
  }
  throw lastError || new Error('Request failed: '+url);
}

function absoluteSherdogUrl(href) {
  try { return new URL(href,'https://www.sherdog.com').toString(); } catch { return null; }
}

function parseSherdogEventFighters(html) {
  const found=[];
  const seen=new Set();
  for(const match of String(html||'').matchAll(/<a\b[^>]*href=["'](\/fighter\/[a-z0-9][a-z0-9-]*-\d+)["'][^>]*>([\s\S]*?)<\/a>/gi)){
    const href=absoluteSherdogUrl(match[1]);
    const label=text(match[2]);
    if(!href||!label||seen.has(href)) continue;
    seen.add(href);
    found.push({href,label});
  }
  return found;
}

function targetAlias(name) {
  return HISTORY_ALIASES.get(normalize(name)) || name;
}

function matchEventFighter(entries,name) {
  const alias=targetAlias(name);
  return entries.find(entry=>normalize(entry.label)===normalize(name)) ||
    entries.find(entry=>normalize(entry.label)===normalize(alias)) ||
    entries.find(entry=>likelySameName(entry.label,name)) ||
    entries.find(entry=>likelySameName(entry.label,alias)) ||
    null;
}

async function sherdogHistoryLookup(url,expectedName) {
  let html;
  try { html=await fetchText(url,{attempts:3,timeout:12000}); } catch { return null; }
  const profile=parseSherdogCareerProfile(html,url);
  if(!profile?.name) return null;
  const alias=targetAlias(expectedName);
  if(!likelySameName(profile.name,expectedName) && !likelySameName(profile.name,alias)) return null;
  return profile;
}

async function resolveSherdogProfile(name,eventFighters,cacheEntry,expectedRecord) {
  const checked=new Set();
  const candidates=[];
  const add = url => {
    if(!url || !/^https:\/\/www\.sherdog\.com\/fighter\//i.test(url) || checked.has(url)) return;
    checked.add(url);
    candidates.push(url);
  };
  add(matchEventFighter(eventFighters,name)?.href);
  add(cacheEntry?.sourceUrl);
  add(SHERDOG_PROFILE_HINTS.get(normalize(name)));

  const verify = async () => {
    for(const url of candidates.splice(0)){
      const profile=await sherdogHistoryLookup(url,name);
      if(!profile?.historyComplete || !Array.isArray(profile.history) || !profile.history.length) continue;
      const record=parseRecord(profile.record);
      // Identical names can refer to different people. Never pick an unrelated
      // Sherdog search result merely because the display name matches.
      if(expectedRecord && (!record ||
          record.wins!==expectedRecord.wins || record.losses!==expectedRecord.losses ||
          record.draws!==expectedRecord.draws)) continue;
      return {profile,url};
    }
    return null;
  };

  const direct=await verify();
  if(direct) return direct;

  // A fighter might be removed from an event card or use a different ring name.
  // Search the individual profile directory instead of failing the whole event.
  for(const term of new Set([targetAlias(name),name])){
    let html;
    try {
      html=await fetchText('https://www.sherdog.com/stats/fightfinder?SearchTxt='+encodeURIComponent(term),{attempts:2,timeout:12000});
    } catch(error) {
      console.warn('Sherdog fighter search unavailable for '+name+': '+error.message);
      continue;
    }
    for(const entry of parseSherdogEventFighters(html)){
      if(likelySameName(entry.label,name) || likelySameName(entry.label,targetAlias(name))) add(entry.href);
    }
    const match=await verify();
    if(match) return match;
  }
  return null;
}

async function sherdogRecordLookup(url,expectedName) {
  let html;
  try { html=await fetchText(url,{attempts:3,timeout:12000}); } catch { return null; }
  const profile=parseSherdogCareerProfile(html,url);
  if(!profile?.record || !profile?.name || !likelySameName(profile.name,expectedName)) return null;
  return {
    name:profile.name,
    record:profile.record,
    source:'Sherdog',
    sourceUrl:url,
    historyComplete:profile.historyComplete === true,
    history:Array.isArray(profile.history) ? profile.history : []
  };
}

async function readJson(path,fallback) {
  try { return JSON.parse(await fs.readFile(path,'utf8')); } catch { return fallback; }
}

async function resolvePostPath(input) {
  if(input) return input;
  const names=(await fs.readdir('_posts'))
    .filter(name=>/\.md$/i.test(name))
    .sort()
    .reverse();
  for(const name of names){
    const path='_posts/'+name;
    let source='';
    try { source=await fs.readFile(path,'utf8'); } catch { continue; }
    if(!/^published:\s*false\s*$/mi.test(source)) continue;
    if(!source.includes('data-writer-block="tale"')) continue;
    // Selection and rewriting must use the same supported Tale markup. Custom
    // article graphics are not safe to rewrite with the standard refresh routine.
    if(!extractTaleConfigs(source).length){
      console.warn('Skipping draft with custom or unsupported Tale graphics: '+path);
      continue;
    }
    return path;
  }
  return null;
}

function parseSherdogEventLinks(html) {
  const out=[];
  const seen=new Set();
  for(const match of String(html||'').matchAll(/<a\b[^>]*href=["'](\/events\/[a-z0-9][^"'?#]*-\d+)["'][^>]*>([\s\S]*?)<\/a>/gi)){
    const href=absoluteSherdogUrl(match[1]);
    const label=text(match[2]);
    if(!href||seen.has(href)) continue;
    seen.add(href);
    out.push({href,label});
  }
  return out.slice(0,20);
}

async function discoverSherdogEventUrl(targetNames) {
  const indexHtml=await fetchText(SHERDOG_UPCOMING_URL,{attempts:3,timeout:15000});
  const candidates=parseSherdogEventLinks(indexHtml);
  if(!candidates.length) throw new Error('Sherdog upcoming-events page exposed no event links.');

  let best=null;
  await mapLimit(candidates,3,async candidate=>{
    await sleep(60);
    let html;
    try { html=await fetchText(candidate.href,{attempts:2,timeout:12000}); } catch { return; }
    const entries=parseSherdogEventFighters(html);
    const matched=targetNames.filter(name=>matchEventFighter(entries,name)).length;
    if(!best || matched>best.matched) best={...candidate,matched,total:entries.length};
  });
  const required=Math.min(6,Math.max(2,Math.ceil(targetNames.length*0.4)));
  if(!best || best.matched<required){
    throw new Error('Could not match draft fighters to a Sherdog upcoming event; best match was '+(best?.matched||0)+'/'+targetNames.length+'.');
  }
  console.log('Matched Sherdog event: '+best.href+' ('+best.matched+'/'+targetNames.length+' draft fighters)');
  return best.href;
}

async function mapLimit(items,limit,worker) {
  const results=new Array(items.length);
  let cursor=0;
  async function run(){
    while(true){
      const index=cursor++;
      if(index>=items.length) return;
      results[index]=await worker(items[index],index);
    }
  }
  await Promise.all(Array.from({length:Math.min(limit,items.length||1)},run));
  return results;
}

function extractTaleConfigs(markdown) {
  const fights=[];
  for(const match of markdown.matchAll(/<section class="article-html-visual" data-writer-block="tale" data-writer-config="([^"]+)">[\s\S]*?<\/section>/g)){
    const config=JSON.parse(decodeURIComponent(match[1]));
    fights.push(config);
  }
  return fights;
}

function formatDate(value) {
  if(!value) return '';
  const date=new Date(String(value).length===10 ? value+'T12:00:00Z' : value);
  if(Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
}

function recentPromotion(fight) {
  const explicit=String(fight?.promotion || '').trim();
  if(explicit) return explicit;
  const event=String(fight?.event || fight?.eventName || '').trim();
  const numbered=event.match(/^UFC\s+(\d+)\b/i);
  if(numbered) return 'UFC ' + numbered[1];
  if(/^UFC\s+Fight\s+Night/i.test(event)) return 'UFC Fight Night';
  const broadcast=event.match(/^UFC\s+on\s+(?:ESPN|ABC|FOX)\s*\d*/i);
  if(broadcast) return broadcast[0].trim();
  if(/^Dana White(?:'|’)?s Contender Series|^DWCS\b/i.test(event)) return 'DWCS';
  if(/^Road to UFC/i.test(event)) return 'Road to UFC';
  const regional=event.match(/^(?:LFA|OKTAGON|Cage Warriors|Fury FC|Fight Club Rush|BFL|MCC|RIZIN)\s*\d*/i);
  if(regional) return regional[0].trim();
  return event ? event.split(':')[0].trim() : '';
}

function recentDisplayDetail(row) {
  const raw=String(row?.detail||'').trim();
  const datePattern=/\b[A-Z][a-z]{2} \d{1,2},? \d{4}$/;
  const sections=raw.split(/\s+·\s+/);
  const date=sections.length>1 && datePattern.test(sections.at(-1)) ? sections.pop() : '';
  const method=sections.join(' · ');
  const promotion=String(row?.promotion||'').trim();
  const round=String(row?.round||'').trim().replace(/^R\s*/i,'');
  const showRound=/^[1-5]$/.test(round) && !/\bdecision\b/i.test(method) && !/\bR\s*[1-5]\b/i.test(method);
  return [promotion,method,showRound?'R'+round:'',date].filter(Boolean).join(' · ');
}

function recentRows(history) {
  return (history||[]).slice(0,5).map(fight=>({
    result:String(fight.result||'').toUpperCase(),
    opponent:fight.opponent || fight.opponentName || '',
    detail:[fight.method||'',formatDate(fight.date)].filter(Boolean).join(' · '),
    promotion:recentPromotion(fight),
    round:/\b(?:KO|TKO|Submission|DQ|No Contest)\b/i.test(String(fight.method||'')) ? String(fight.round||'') : ''
  })).filter(row=>row.result||row.opponent);
}

function lastFive(rows) {
  const counts={W:0,L:0,D:0,NC:0};
  for(const row of (rows||[]).slice(0,5)){
    const result=String(row.result||'').toUpperCase();
    if(Object.hasOwn(counts,result)) counts[result]++;
  }
  if(!Object.values(counts).some(Boolean)) return '';
  let value=counts.W+'-'+counts.L;
  if(counts.D) value+='-'+counts.D;
  if(counts.NC) value+=', '+counts.NC+' NC';
  return value;
}

function escapeHtml(value) {
  return String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

function portrait(fighter) {
  const p=fighter?.portrait||{};
  return {
    x:Number.isFinite(+p.x)?+p.x:50,
    y:Number.isFinite(+p.y)?+p.y:50,
    zoom:Number.isFinite(+p.zoom)?+p.zoom:100
  };
}

function recentMarkup(rows) {
  return (rows||[]).map(row=>{
    const result=String(row.result||'').toUpperCase();
    const resultClass=result==='W'?'win':result==='L'?'loss':'draw';
    return '<div class="fc-form-row"><span class="fc-result '+resultClass+'">'+escapeHtml(result||'—')+
      '</span><div class="fc-form-copy"><strong>'+escapeHtml(row.opponent||'')+
      '</strong><small>'+escapeHtml(recentDisplayDetail(row))+'</small></div></div>';
  }).join('');
}

function portraitMarkup(side,fighter) {
  const p=portrait(fighter);
  const image=String(fighter?.image||'').trim();
  return '<div class="fc-portrait ring-'+side+'" data-portrait-side="'+(side==='left'?'a':'b')+'">'+
    '<span class="fc-ring"></span><span class="fc-ring fc-ring-inner"></span>'+
    (image?'<img class="fc-portrait-source" data-portrait-source src="'+escapeHtml(image)+'" alt="'+escapeHtml(fighter?.name||'')+
      '" data-portrait-x="'+p.x+'" data-portrait-y="'+p.y+'" data-portrait-zoom="'+p.zoom+'">':'')+
    '</div>';
}

function topMarkup(side,fighter) {
  const odds=String(fighter?.odds||'').trim()||'—';
  const oddsClass=side==='left'?' fc-red-odds':' fc-blue-odds';
  const liveSide=side==='left'?'a':'b';
  return '<div class="fc-fighter fc-'+side+'">'+portraitMarkup(side,fighter)+
    '<div class="fc-meta"><span class="fc-division">'+escapeHtml(fighter?.division||'')+
    '</span><h2>'+escapeHtml(fighter?.name||'')+
    (/^(?:#?(?:[1-9]|1[0-5]))$/.test(String(fighter?.rank||'').trim()) ? '<span class="fc-meta-rank" title="UFC Meta ranking">#'+String(fighter.rank).trim().replace(/^#/,'')+'</span>' : '')+
    '</h2><div class="fc-meta-strip"><div class="fc-odds'+oddsClass+'" data-live-odds-side="'+liveSide+
    '" data-live-odds-fighter="'+escapeHtml(fighter?.name||'')+'" data-live-odds-state="pending"><span>ML</span><strong data-live-odds-value>'+
    escapeHtml(odds)+'</strong></div><div class="fc-last5"><span class="fc-last5-record">'+
    escapeHtml(fighter?.last5||'—')+'</span><span class="fc-last5-label">Last 5</span></div></div></div></div>';
}

function buildTale(config) {
  const a=config.a||{}, b=config.b||{}, rows=config.rows||[];
  const taleRows=rows.map(row=>
    '<div class="fc-tale-row"><strong>'+escapeHtml(row.a||'—')+
    '</strong><span>'+escapeHtml(row.label||'')+'</span><strong>'+escapeHtml(row.b||'—')+'</strong></div>'
  ).join('');
  const recentA=recentMarkup(a.recent), recentB=recentMarkup(b.recent);
  const recent=recentA||recentB
    ? '<div class="fc-form-section"><div class="fc-section-title fc-form-title"><span>Recent Form</span></div>'+
      '<div class="fc-form-wrap"><div class="fc-column"><div class="fc-mobile-column-label"><span>RECENT FORM</span><strong>'+
      escapeHtml(a.name||'Fighter A')+'</strong></div>'+recentA+
      '</div><div class="fc-column"><div class="fc-mobile-column-label"><span>RECENT FORM</span><strong>'+
      escapeHtml(b.name||'Fighter B')+'</strong></div>'+recentB+'</div></div></div>'
    : '';
  const opponents=(a.opponentsRecord||b.opponentsRecord||a.opponentsPct||b.opponentsPct)
    ? '<div class="fc-opponents"><div class="fc-opponent-stat"><strong>'+escapeHtml(a.opponentsRecord||'—')+
      '</strong><span>'+escapeHtml(a.opponentsPct||'')+'</span></div><div class="fc-opponent-label">OPPONENTS COMBINED RECORD</div>'+
      '<div class="fc-opponent-stat"><strong>'+escapeHtml(b.opponentsRecord||'—')+'</strong><span>'+
      escapeHtml(b.opponentsPct||'')+'</span></div></div>'
    : '';
  const eventDate=String(config.eventDate||a.source?.bookingDate||b.source?.bookingDate||'').trim();
  const inner='<div class="fight-compare-sleek" data-live-odds-matchup data-live-odds-fighter-a="'+escapeHtml(a.name||'')+
    '" data-live-odds-fighter-b="'+escapeHtml(b.name||'')+'" data-live-odds-event-date="'+escapeHtml(eventDate)+'"><div class="fc-shell">'+
    '<div class="fc-top">'+topMarkup('left',a)+
    '<div class="fc-center-badge"><strong>MATCHUP</strong><i></i></div>'+topMarkup('right',b)+'</div>'+
    '<div class="fc-tale"><div class="fc-section-title"><span>Tale of the Tape</span></div>'+taleRows+'</div>'+
    recent+opponents+'</div></div>';
  return '<section class="article-html-visual" data-writer-block="tale" data-writer-config="'+
    encodeURIComponent(JSON.stringify(config))+'">\n'+inner+'\n</section>';
}

const POST_PATH=await resolvePostPath(POST_PATH_INPUT);
if(!POST_PATH){
  console.log('No Tale-based article draft found; nothing to refresh.');
  process.exit(0);
}
console.log('Opponent-strength article: '+POST_PATH);
const markdown=await fs.readFile(POST_PATH,'utf8');
const configs=extractTaleConfigs(markdown);
if(!configs.length) throw new Error('No standard Tale blocks found in '+POST_PATH+'; custom graphics require a compatible refresh path.');

const writerData=await readJson(WRITER_PATH,{fighters:[]});
const directory=new Map((writerData.fighters||[]).map(fighter=>[normalize(fighter.name),fighter]));
const targetNames=[...new Set(configs.flatMap(config=>[config.a?.name,config.b?.name]).filter(Boolean))];
console.log('Refreshing all-career opponent strength for '+targetNames.length+' fighters.');

const profiles=new Map();
const expectedRecords=new Map();
for(const config of configs){
  const recordRow=(config.rows||[]).find(row=>normalize(row.label)==='record');
  for(const side of ['a','b']){
    const name=config[side]?.name;
    const record=parseRecord(recordRow?.[side]);
    if(name && record) expectedRecords.set(normalize(name),record);
  }
}
const existing=await readJson(CACHE_PATH,{schemaVersion:1,updatedAt:null,fighters:{},opponents:{}});
const SHERDOG_EVENT_URL=SHERDOG_EVENT_URL_INPUT || await discoverSherdogEventUrl(targetNames);
const eventHtml=await fetchText(SHERDOG_EVENT_URL,{attempts:3,timeout:15000});
const eventFighters=parseSherdogEventFighters(eventHtml);
if(eventFighters.length<2) throw new Error('Sherdog event page exposed too few fighter links.');

const unresolvedProfiles=[];
await mapLimit(targetNames,3,async name=>{
  await sleep(90);
  const result=await resolveSherdogProfile(
    name,eventFighters,existing.fighters?.[dataKey(name)],expectedRecords.get(normalize(name))
  );
  if(!result){
    unresolvedProfiles.push(name);
    console.warn('WARNING: No verified complete Sherdog profile for '+name+'; leaving its previous data unchanged.');
    return;
  }
  profiles.set(normalize(name),result.profile);
  console.log('History '+name+': '+result.profile.history.length+' pro bouts via Sherdog ['+result.url+']');
});
existing.schemaVersion=1;
existing.fighters ||= {};
existing.opponents ||= {};
const now=Date.now();
const opponentTargets=new Map();
for(const profile of profiles.values()){
  for(const fight of profile.history){
    const name=String(fight.opponent||'').trim();
    const url=fight.opponentSourceUrl || null;
    if(!name) continue;
    const key=url || normalize(name);
    if(!opponentTargets.has(key)) opponentTargets.set(key,{name,url});
  }
}
console.log('Resolving '+opponentTargets.size+' unique opponent records from direct Sherdog profiles.');

const opponentRecords=new Map();
const unresolved=[];
await mapLimit([...opponentTargets.values()],4,async target=>{
  const name=target.name;
  const cacheKey=normalize(name);
  const cached=existing.opponents[cacheKey];
  if(cached?.record && cached?.sourceUrl===target.url && cached.historyComplete===true && Array.isArray(cached.history) && Date.now()-Date.parse(cached.checkedAt||0)<MAX_RECORD_AGE_MS){
    opponentRecords.set(cacheKey,cached);
    return;
  }

  await sleep(70);
  let hit=target.url ? await sherdogRecordLookup(target.url,name) : null;
  if(!parseRecord(hit?.record)){
    // A temporary third-party failure must not discard a previously verified
    // record for the same exact opponent profile URL.
    if(target.url && cached?.sourceUrl===target.url && parseRecord(cached.record)){
      opponentRecords.set(cacheKey,cached);
      console.warn('Using last verified opponent record for '+name+' ['+target.url+']');
      return;
    }
    unresolved.push(name+(target.url?' ['+target.url+']':''));
    return;
  }
  const entry={...hit,name,checkedAt:new Date().toISOString()};
  existing.opponents[cacheKey]=entry;
  opponentRecords.set(cacheKey,entry);
});

if(unresolved.length){
  console.warn('WARNING: '+unresolved.length+' opponent records unresolved. Fighters depending on them will not be overwritten: '+unresolved.sort().join(', '));
}
const strengthByName=new Map();
const incompleteFighters=[...unresolvedProfiles];
for(const name of targetNames){
  const profile=profiles.get(normalize(name));
  if(!profile) continue;
  const records=profile.history.map(fight=>opponentRecords.get(normalize(fight.opponent)));
  if(records.some(record=>!record)){
    incompleteFighters.push(name);
    console.warn('WARNING: Incomplete opponent records for '+name+'; retaining existing data.');
    continue;
  }
  const parsed=records.map(record=>parseRecord(record.record));
  const wins=parsed.reduce((sum,row)=>sum+row.wins,0);
  const losses=parsed.reduce((sum,row)=>sum+row.losses,0);
  const draws=parsed.reduce((sum,row)=>sum+row.draws,0);
  const denominator=wins+losses;
  if(!denominator){
    incompleteFighters.push(name);
    console.warn('WARNING: No opponent W/L denominator for '+name+'; retaining existing data.');
    continue;
  }
  const quality=calculateOpponentQuality(profile.history,opponentRecords);
  if(!quality) console.warn('Opponent Quality withheld for '+name+': one or more verified historical opponent ledgers unavailable.');
  const strength={
    quality,
    record:wins+'-'+losses,
    winPct:Math.round(wins/denominator*100),
    wins,losses,draws,
    bouts:profile.history.length,
    uniqueOpponents:new Set(profile.history.map(fight=>normalize(fight.opponent))).size,
    checkedAt:new Date().toISOString(),
    complete:true
  };
  strengthByName.set(normalize(name),strength);
  existing.fighters[dataKey(name)]={
    name,
    record:profile.record||null,
    checkedAt:new Date().toISOString(),
    source:profile.source||null,
    sourceUrl:profile.sourceUrl||null,
    historyComplete:true,
    history:profile.history,
    recent:profile.history.slice(0,5),
    opponentStrength:strength
  };
  console.log(name+': '+strength.record+' / '+strength.winPct+'% ('+strength.bouts+' bouts)');
}
if(!strengthByName.size) throw new Error('No complete fighter strength profiles were refreshed; refusing to publish.');
existing.updatedAt=new Date().toISOString();
existing.lastRefresh={
  postPath:POST_PATH,eventUrl:SHERDOG_EVENT_URL,checkedAt:existing.updatedAt,
  requested:targetNames.length,refreshed:strengthByName.size,
  unresolvedFighters:[...new Set(incompleteFighters)].sort()
};
await fs.writeFile(CACHE_PATH,JSON.stringify(existing,null,2)+'\n');

let changed=0;
const updatedMarkdown=markdown.replace(
  /<section class="article-html-visual" data-writer-block="tale" data-writer-config="([^"]+)">[\s\S]*?<\/section>/g,
  (whole,encoded)=>{
    const config=JSON.parse(decodeURIComponent(encoded));
    let touched=false;
    for(const side of ['a','b']){
      const fighter=config[side];
      const cached=existing.fighters[dataKey(fighter?.name)];
      if(!fighter||!cached||!strengthByName.has(normalize(fighter.name))) continue;
      // Preserve manually reviewed recent form, Last 5 and career statistics.
      // This refresh is responsible only for opponent-strength fields.
      fighter.opponentsRecord=cached.opponentStrength.record;
      fighter.opponentsPct=cached.opponentStrength.winPct+'%';
      if(cached.opponentStrength.quality?.complete) fighter.opponentQuality=cached.opponentStrength.quality;
      else delete fighter.opponentQuality;
      touched=true;
    }
    if(!touched) return whole;
    changed++;

    // Update only the bounded opponent context on Codec graphics. Older
    // published articles retain their historical refresh path.
    if (whole.includes('class="codec-comparison codec-tale"')) {
      return comparisonGraphics.replaceOpponentContext(whole, config);
    }
    const encodedConfig=encodeURIComponent(JSON.stringify(config));
    const updated=whole.replace(
      /data-writer-config="[^"]*"/,
      'data-writer-config="'+encodedConfig+'"'
    );
    const tail=updated.match(/<\/div><\/div>\s*<\/section>$/)?.[0];
    if(!tail) throw new Error('Unexpected Tale layout in '+POST_PATH);
    const body=updated.slice(0,-tail.length);
    const previous=body.indexOf('<div class="fc-opponents">');
    const prefix=previous>=0?body.slice(0,previous):body;
    const a=config.a||{},b=config.b||{};
    const opponents=(a.opponentsRecord||b.opponentsRecord||a.opponentsPct||b.opponentsPct)
      ? '<div class="fc-opponents"><div class="fc-opponent-stat"><strong>'+escapeHtml(a.opponentsRecord||'—')+
        '</strong><span>'+escapeHtml(a.opponentsPct||'')+'</span></div><div class="fc-opponent-label">OPPONENTS COMBINED RECORD</div>'+
        '<div class="fc-opponent-stat"><strong>'+escapeHtml(b.opponentsRecord||'—')+'</strong><span>'+
        escapeHtml(b.opponentsPct||'')+'</span></div></div>'
      : '';
    const qa=Number.isFinite(a.opponentQuality?.score) ? a.opponentQuality : null;
    const qb=Number.isFinite(b.opponentQuality?.score) ? b.opponentQuality : null;
    const quality=(qa || qb)
      ? '<div class="fc-opponent-quality"><div class="fc-quality-value"><strong>'+escapeHtml(qa ? qa.score.toFixed(1) : '—')+'</strong><span>'+escapeHtml(qa ? 'Recent 6: '+qa.recent6.toFixed(1) : 'Awaiting verified history')+'</span></div><div class="fc-quality-label">OPPONENT QUALITY <small>FULL CAREER · /100</small></div><div class="fc-quality-value"><strong>'+escapeHtml(qb ? qb.score.toFixed(1) : '—')+'</strong><span>'+escapeHtml(qb ? 'Recent 6: '+qb.recent6.toFixed(1) : 'Awaiting verified history')+'</span></div></div>'
      : '';
    return prefix+opponents+quality+tail;
  }
);
await fs.writeFile(POST_PATH,updatedMarkdown);

console.log('Updated '+changed+' Tale blocks and '+strengthByName.size+'/'+targetNames.length+' fighter strength profiles.');
if(incompleteFighters.length) console.warn('Needs follow-up: '+[...new Set(incompleteFighters)].sort().join(', '));
