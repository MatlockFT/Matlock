import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const BASE='https://camomma.org';
const clean=v=>String(v??'').replace(/\s+/g,' ').trim();
const norm=v=>clean(v).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const slug=v=>norm(v).replace(/ /g,'-').slice(0,90);
const datePattern=/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(20\d{2})\b/i;
const months=['january','february','march','april','may','june','july','august','september','october','november','december'];
const pad=n=>String(n).padStart(2,'0');
function dateFrom(text){
  const m=clean(text).match(datePattern); if(!m)return '';
  const d=m[3]+'-'+pad(months.indexOf(m[1].toLowerCase())+1)+'-'+pad(m[2]);
  const instant=new Date(d+'T12:00:00Z'); return Number.isFinite(+instant)&&instant.toISOString().slice(0,10)===d?d:'';
}
function pacificStart(date, text){
  const m=clean(text).match(/\bStarts\s+(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\b/i);
  if(!m||+m[1]<1||+m[1]>12||+(m[2]||0)>59)return '';
  const hour=(+m[1]%12)+(m[3].toUpperCase()==='PM'?12:0);
  const minute=+(m[2]||0);
  const fmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
  for(const offset of ['-08:00','-07:00']){
    const iso=date+'T'+pad(hour)+':'+pad(minute)+':00'+offset;
    const p=Object.fromEntries(fmt.formatToParts(new Date(iso)).map(x=>[x.type,x.value]));
    if(p.year+'-'+p.month+'-'+p.day===date&&+p.hour===hour&&+p.minute===minute)return iso;
  }
  return '';
}
function promotionName(title){
  if(/^559 fights\b/i.test(title))return '559 Fights';
  if(/^FXC\b/i.test(title))return 'FXC MMA';
  if(/^UNF\b/i.test(title))return 'UNF';
  if(/^SUNDOWN\b/i.test(title))return 'SUNDOWN';
  if(/^Hendo.s Fight Night\b/i.test(title))return "Hendo's Fight Night";
  return clean(title.replace(/\s+(?:\d+|[IVX]+)$/i,''));
}
export function parseCamoDetail({url,title,text,listingCity}){
  const lines=String(text).split(/\r?\n/).map(clean).filter(Boolean);
  const titleIndex=lines.indexOf(clean(title));
  if(titleIndex<0)throw Error('Missing event heading: '+url);
  const when=lines.indexOf('When',titleIndex),venueIndex=lines.indexOf('Venue',when+1);
  if(when<0||venueIndex<0)throw Error('Missing When/Venue: '+url);
  const whenText=lines.slice(when+1,venueIndex).join(' ');
  const date=dateFrom(whenText); const venue=lines[venueIndex+1];
  let end=lines.findIndex((x,i)=>i>venueIndex&&/^(Weigh-in|Bout Card|Directions\b)/i.test(x));
  if(end<0)end=Math.min(lines.length,venueIndex+6);
  const address=lines.slice(venueIndex+2,end);
  let city='';
  for(const line of address){const m=line.match(/^([A-Za-z][A-Za-z .'-]+),\s*CA(?:\s+\d{5}(?:-\d{4})?)?$/i); if(m){city=clean(m[1]);break;}}
  if(!city&&listingCity&&/^[A-Za-z][A-Za-z .'-]+$/.test(listingCity))city=clean(listingCity);
  // Official state fairground directory corroborates this malformed CAMO address:
  // https://cdtfa.ca.gov/taxes-and-fees/state-fairgrounds-list.htm
  if(!city&&/fresno fair\s*grounds/i.test(venue||'')&&address.some(x=>/1121\s+s\.?\s*chance/i.test(x)))city='Fresno';
  if(!date||!venue||!city)throw Error('Unresolved event location/date: '+url);
  if(city===city.toUpperCase())city=city.toLowerCase().replace(/\b[a-z]/g,x=>x.toUpperCase());
  const levelText=lines.slice(Math.max(0,titleIndex-5),titleIndex+4).join(' ');
  const level=/\bpro[_ -]am\b/i.test(levelText)?'pro-am':/\bamateur\b/i.test(levelText)?'amateur':'';
  if(!level)throw Error('Missing competition classification: '+url);
  const starts=pacificStart(date,whenText);
  return {title:clean(title),promotion:promotionName(title),date,venue,city,state:'CA',level,official_url:url,...(starts?{starts_at:starts}:{})};
}
function listRange(text){
  const m=String(text).match(/Showing\s+([\d,]+)\s*[–—-]\s*([\d,]+)\s+of\s+([\d,]+)/i);
  return m?m.slice(1).map(x=>Number(x.replace(/,/g,''))):null;
}
const canonicalUrl=value=>{try{const u=new URL(value);return u.origin+u.pathname.replace(/\/$/,'');}catch{return '';}};
const monthShort=months.map(x=>x.slice(0,3));
export function parseCamoCard(card, previous=[]){
  const url=canonicalUrl(card.url);
  if(!url.startsWith(BASE+'/events/'))throw Error('Invalid CAMO card URL');
  const text=clean(card.text);
  const dateMatch=text.match(/^([A-Za-z]{3,9})\s*(\d{1,2})\s*,?\s*(20\d{2})\s*/);
  if(!dateMatch)throw Error('Unrecognized CAMO card date: '+url);
  const mo=monthShort.indexOf(dateMatch[1].toLowerCase().slice(0,3));
  const date=mo<0?'':dateFrom(months[mo]+' '+dateMatch[2]+' '+dateMatch[3]);
  if(!date)throw Error('Invalid CAMO card date: '+url);
  const body=text.slice(dateMatch[0].length);
  const match=body.match(/^(.*?)\s*·\s*(.+?),\s*CA$/i);
  if(!match)throw Error('Unrecognized CAMO venue/city: '+url);
  const left=clean(match[1]);let city=clean(match[2]);
  if(/fresno fair\s*grounds/i.test(left)&&/^1121\s+s\.?\s*chance/i.test(city))city='Fresno';
  if(!/^[A-Za-z][A-Za-z .'-]+$/.test(city))throw Error('Unresolved CAMO city: '+url);
  if(city===city.toUpperCase())city=city.toLowerCase().replace(/\b[a-z]/g,x=>x.toUpperCase());
  const prior=previous.find(p=>canonicalUrl(p.official_url)===url);
  // Never infer title or date from a slug; older slugs can carry wrong event numbers.
  // Existing metadata is reusable only when the entire visible listing agrees.
  const priorMatch=prior&&prior.date===date&&norm(prior.location)===norm(city+', CA')&&norm(left)===norm(prior.title+' '+prior.venue);
  let title='',venue='';
  if(priorMatch){title=prior.title;venue=prior.venue;}
  else{
    const headings=(card.headings||[]).map(clean).filter(Boolean);
    title=headings.find(h=>left.startsWith(h+' '))||'';
    if(!title){
      const lines=String(card.text).split(/\r?\n/).map(clean).filter(Boolean);
      const candidate=lines.find(h=>left.startsWith(h+' ')&&!/^\d+$/.test(h));
      if(candidate)title=candidate;
    }
    if(!title)throw Error('Unable to separate CAMO title and venue: '+url);
    venue=clean(left.slice(title.length));
    if(!venue)throw Error('Missing CAMO venue: '+url);
  }
  return {title,venue,city,state:'CA',date,promotion:priorMatch?prior.promotion:promotionName(title),level:priorMatch?prior.level:'regional',official_url:url,
    camo_detail_status:priorMatch&&prior.starts_at?'retained_verified_details':'listing_only',
    ...(priorMatch&&prior.starts_at?{starts_at:prior.starts_at}:{})};
}
export async function loadCamoCalendar(previous=[]){
  const {chromium}=await import('playwright');
  const browser=await chromium.launch({headless:true});
  try{
    const context=await browser.newContext();
    const page=await context.newPage();
    const links=new Map();let total=null,expected=1;
    for(let n=1;n<=30;n++){
      const url=BASE+'/events'+(n===1?'':'?page='+n);
      const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:25000});
      if(!response?.ok())throw Error('HTTP '+response?.status());
      await page.waitForFunction(()=>/Showing\s+[\d,]+\s*[–—-]\s*[\d,]+\s+of\s+[\d,]+/i.test(document.body.innerText),null,{timeout:25000});
      const range=listRange(await page.locator('body').innerText());
      if(!range||range[0]!==expected||(total!==null&&range[2]!==total))throw Error('CAMO pagination changed or incomplete at page '+n);
      total=range[2];
      const cards=await page.locator('a[href*="/events/"]').evaluateAll(as=>as.map(a=>({url:a.href,text:a.innerText,headings:[...a.querySelectorAll('h1,h2,h3,h4,[role="heading"]')].map(h=>h.innerText)})));
      const found=new Map();
      for(const card of cards){
        const u=canonicalUrl(card.url);
        if(!u.startsWith(BASE+'/events/')||!/^\/events\/[^/]+$/.test(new URL(u).pathname))continue;
        found.set(u,parseCamoCard(card,previous));
      }
      if(found.size!==range[1]-range[0]+1)throw Error('CAMO card count mismatch at page '+n+': '+found.size);
      for(const [u,c] of found){if(links.has(u))throw Error('Duplicate CAMO link across pages: '+u);links.set(u,c);}
      if(range[1]===total)break;
      expected=range[1]+1;
    }
    if(!total||links.size!==total)throw Error('Incomplete CAMO calendar: '+links.size+'/'+total);
    const out=[...links.values()];
    // Discovery is authoritative independently of detail-page availability.
    // Bound enrichment to four incomplete records each run; never discard a valid listing because a detail page fails.
    const incomplete=out.filter(x=>x.camo_detail_status==='listing_only').slice(0,4);
    for(const item of incomplete){
      const p=await context.newPage();
      try{
        const response=await p.goto(item.official_url,{waitUntil:'domcontentloaded',timeout:12000});
        if(!response?.ok())throw Error('HTTP '+response?.status());
        await p.waitForFunction(()=>document.querySelector('h1')&&/\bWhen\b/.test(document.body.innerText)&&/\bVenue\b/.test(document.body.innerText),null,{timeout:8000});
        const detail=parseCamoDetail({url:item.official_url,title:await p.locator('h1').first().innerText(),text:await p.locator('body').innerText(),listingCity:item.city});
        if(detail.date!==item.date||norm(detail.title)!==norm(item.title)||norm(detail.city)!==norm(item.city)||norm(detail.venue)!==norm(item.venue))throw Error('detail conflicts with listing');
        Object.assign(item,detail,{camo_detail_status:'live_detail'});
      }catch(error){console.warn('CAMO detail unavailable '+item.official_url+': '+error.message);}
      finally{await p.close();}
    }
    console.log('CAMO listing coverage: '+out.length+'/'+total+'; '+out.filter(x=>x.camo_detail_status==='listing_only').length+' listing-only; '+out.filter(x=>x.camo_detail_status==='retained_verified_details').length+' retained details; '+out.filter(x=>x.camo_detail_status==='live_detail').length+' live details');
    return out;
  }finally{await browser.close();}
}
export function sameCamoEvent(a,b){
  if(a.date!==b.date||norm(a.location)!==norm(b.location))return false;
  if(norm(a.title)===norm(b.title))return true;
  // Explicit 559 event number, not the numeric promotion name.
  const number=e=>norm(e.title).match(/\b559 fights (\d+)\b/)?.[1];
  return Boolean(number(a)&&number(a)===number(b));
}
function selfTest(){
  const x=parseCamoDetail({url:BASE+'/events/559-fights-129-l1828',title:'559 Fights 129',text:'pro_am\n559 Fights 129\nPromoted by Jeremy Luchau\nWhen\nSunday, December 6, 2026\nStarts 3:00 PM\nVenue\nEagle Mountain Casino\n1850 West Street\nPorterville, CA 93257\nDirections →\nWeigh-in\nSaturday, December 5, 2026'});
  assert.equal(x.level,'pro-am');assert.equal(x.starts_at,'2026-12-06T15:00:00-08:00');assert.equal(x.city,'Porterville');
  assert.equal(pacificStart('2027-07-02','Starts 6:00 PM'),'2027-07-02T18:00:00-07:00');
  const y=parseCamoDetail({url:BASE+'/events/example',title:'Absolute Combat Fighting III',text:'amateur\nAbsolute Combat Fighting III\nWhen\nSaturday, February 20, 2027\nStarts 6:00 PM\nVenue\nFresno Fair Grounds\n1121 S. Chance Ave, CA 93702\nDirections →\nWeigh-in'});
  assert.equal(y.city,'Fresno');assert.equal(y.level,'amateur');
  assert.deepEqual(listRange('Showing 16–30 of 30'),[16,30,30]);
  assert.equal(sameCamoEvent({title:'559 Fights 130',date:'2027-02-07',location:'Porterville, CA'},{title:'559 Fights 131',date:'2027-02-07',location:'Porterville, CA'}),false);
  assert.equal(sameCamoEvent({title:'FXC MMA',date:'2027-01-23',location:'Wheatland, CA'},{title:'FXC MMA',date:'2027-01-23',location:'Pleasanton, CA'}),false);
  assert.throws(()=>parseCamoDetail({url:'x',title:'event',text:'event\nWhen\nJanuary 1, 2027\nVenue\nUnknown'}));
  const prior={official_url:BASE+'/events/559-fights-130-l1932',title:'559 Fights 131',venue:'Eagle Mountain Casino',location:'Porterville, CA',date:'2027-02-07',promotion:'559 Fights',level:'amateur',starts_at:'2027-02-07T15:00:00-08:00'};
  const card={url:prior.official_url,text:'Feb\n7\n2027\n559 Fights 131\nEagle Mountain Casino · Porterville, CA'};
  const retained=parseCamoCard(card,[prior]);
  assert.equal(retained.title,'559 Fights 131');
  assert.equal(retained.starts_at,prior.starts_at);
  assert.equal(retained.camo_detail_status,'retained_verified_details');
  const changed=parseCamoCard({...card,text:card.text.replace('Feb\n7','Feb\n8'),headings:['559 Fights 131']},[prior]);
  assert.equal(changed.date,'2027-02-08');assert.equal(changed.starts_at,undefined);
  assert.equal(changed.level,'regional');
  const fresh=parseCamoCard({url:BASE+'/events/new',text:'Jan\n23\n2027\nFXC MMA\nHard Rock Live · Wheatland, CA',headings:['FXC MMA']});
  assert.equal(fresh.title,'FXC MMA');assert.equal(fresh.venue,'Hard Rock Live');assert.equal(fresh.starts_at,undefined);
  assert.throws(()=>parseCamoCard({url:BASE+'/events/bad',text:'Jan 23 2027 ambiguous title venue · Unknown, NV'}));
  console.log('CAMO fixture tests passed');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv.includes('--self-test'))selfTest();
  else if(process.argv.includes('--live')){const prior=JSON.parse(await fs.readFile('_data/event_map_regional.json','utf8')).events.filter(e=>e.source_key==='camomma'); const originalLog=console.log; console.log=(...args)=>console.error(...args); const records=await loadCamoCalendar(prior); console.log=originalLog; console.log(JSON.stringify(records,null,2));}
}
