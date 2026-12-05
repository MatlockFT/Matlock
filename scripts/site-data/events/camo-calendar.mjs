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
export async function loadCamoCalendar(){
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
      const cards=await page.locator('a[href*="/events/"]').evaluateAll(as=>as.map(a=>({url:a.href,text:a.innerText})));
      const found=new Map();
      for(const a of cards){
        const u=new URL(a.url);
        if(u.origin!==BASE||!/^\/events\/[^/]+\/?$/.test(u.pathname))continue;
        const m=clean(a.text).match(/·\s*([^·]+?),\s*CA\s*$/i);
        found.set(u.origin+u.pathname.replace(/\/$/,''),m?clean(m[1]):'');
      }
      if(found.size!==range[1]-range[0]+1)throw Error('CAMO card count mismatch at page '+n+': '+found.size);
      for(const [u,c] of found){if(links.has(u))throw Error('Duplicate CAMO link across pages: '+u);links.set(u,c);}
      if(range[1]===total)break;
      expected=range[1]+1;
    }
    if(!total||links.size!==total)throw Error('Incomplete CAMO calendar: '+links.size+'/'+total);
    const items=[...links];const out=[];
    async function detail([url,listingCity]){
      let last;
      for(let attempt=1;attempt<=3;attempt++){
        const p=await context.newPage();
        try{
          const response=await p.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
          if(!response?.ok())throw Error('HTTP '+response?.status());
          await p.waitForFunction(()=>document.querySelector('h1')&&/\bWhen\b/.test(document.body.innerText)&&/\bVenue\b/.test(document.body.innerText),null,{timeout:20000});
          return parseCamoDetail({url,title:await p.locator('h1').first().innerText(),text:await p.locator('body').innerText(),listingCity});
        }catch(e){last=e;console.warn('CAMO detail '+url+' attempt '+attempt+': '+e.message);}
        finally{await p.close();}
        if(attempt<3)await new Promise(resolve=>setTimeout(resolve,1000*attempt));
      }
      throw Error('CAMO detail failed: '+url+' ('+last?.message+')');
    }
    // Low concurrency and fresh tabs to avoid saturating the public calendar.
    for(let i=0;i<items.length;i+=2){
      const results=await Promise.allSettled(items.slice(i,i+2).map(detail));
      for(const result of results){if(result.status==='rejected')throw result.reason;out.push(result.value);}
    }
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
  console.log('CAMO fixture tests passed');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv.includes('--self-test'))selfTest();
  else if(process.argv.includes('--live'))console.log(JSON.stringify(await loadCamoCalendar(),null,2));
}
