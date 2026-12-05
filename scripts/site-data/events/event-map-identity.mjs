import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
// Explicit aliases only; ambiguous acronyms are not generalized across promotions.
const known=[
 ['fury',['fury fc','fury fighting championship']],
 ['ignite fights',['ignite fights']],
 ['fac',['fac','fighting alliance championship']],
 ['wfc',['wfc','world fighting championships']],
 ['roc',['roc','ring of combat']],
 ['island fights',['island fights','square ring promotions island fights']],
 ['cffc',['cffc','cage fury fighting championships']],
 ['lfa',['lfa','legacy fighting alliance']],
 ['559 fights',['559 fights']],
 ['dcs',['dcs','dynasty combat sports']],
 ['cage titans',['cage titans']],
 ['tuff n uff',['tuff n uff']],
 ['caged thunder',['caged thunder']],
 ['peak fighting',['peak fighting championship','peak fighting','pfc']],
 ['flex fight series',['flex fight series','flex fights']],
 ['synergy fc',['synergy fc']],
 ['gladiator challenge',['gladiator challenge']],
 ['shamrock fc',['shamrock fc','shamrock fighting championships']]
];
const prefix=(title,alias)=>title===alias||title.startsWith(alias+' ');
function numberedIdentity(event){
  const title=norm(event.title);
  for(const [key,variants] of known){
    for(const alias of variants){
      if(!prefix(title,alias))continue;
      const tail=title.slice(alias.length).trim();
      let m=tail.match(/^(\d{1,4})(?: |$)/);
      if(!m)for(const other of variants){if(prefix(tail,other)){m=tail.slice(other.length).trim().match(/^(\d{1,4})(?: |$)/);if(m)break;}}
      if(m)return {promotion:key,number:String(Number(m[1]))};
    }
  }
  // Unknown promotion: number must follow the explicit promotion name,
  // never a date, a fighter's name, or an unrelated number in the title.
  const p=norm(event.promotion);
  if(p&&p.length>=4&&prefix(title,p)){
    const m=title.slice(p.length).trim().match(/^(\d{1,4})(?: |$)/);
    if(m)return {promotion:p,number:String(Number(m[1]))};
  }
  return null;
}
export function eventIdentityMatch(a,b){
  if(!a.date||a.date!==b.date||!norm(a.location)||norm(a.location)!==norm(b.location))return '';
  const ta=norm(a.title),tb=norm(b.title);
  if(ta&&ta===tb)return 'exact';
  const ia=numberedIdentity(a),ib=numberedIdentity(b);
  if(ia&&ib&&ia.promotion===ib.promotion&&ia.number===ib.number)return 'numbered_alias';
  return '';
}
export const sameRegionalEvent=(a,b)=>Boolean(eventIdentityMatch(a,b));
function selfTest(){
  const cases=[
    ['Fury FC 126: Fury Fighting Championship 126','FURY FC 126','Houston, TX'],
    ['Ignite Fights 115: Fleck vs. Huff','IGNITE FIGHTS 115 - 12/12','Shakopee, MN'],
    ['FAC 37: Fighting Alliance Championship 37','FAC 37','Independence, MO'],
    ['WFC: World Fighting Championships 200','WFC 200: ilani - 12/19','Ridgefield, WA'],
    ['ROC 92: Ring of Combat 92','Ring of Combat 92','Atlantic City, NJ'],
    ['Square Ring Promotions: Island Fights 102','Island Fights 102','Pensacola, FL'],
    ['CFFC 162: Cage Fury Fighting Championships 162','CFFC 162','Bristol, VA']
  ];
  const event=(title,location='Houston, TX',promotion='')=>({title,location,promotion,date:'2026-12-12'});
  for(const [a,b,location] of cases)assert.equal(eventIdentityMatch(event(a,location),event(b,location)),'numbered_alias',a);
  assert.equal(sameRegionalEvent(event('Fury FC 126'),event('Ignite Fights 126')),false);
  assert.equal(sameRegionalEvent(event('559 Fights 130'),event('559 Fights 131')),false);
  assert.equal(sameRegionalEvent(event('Fury FC 126'),event('Fury FC 126','Austin, TX')),false);
  assert.equal(sameRegionalEvent(event('Fury FC 126'),event('Fury FC 127')),false);
  assert.equal(sameRegionalEvent(event('CFFC BJJ 162'),event('CFFC 162')),false);
  assert.equal(sameRegionalEvent(event('FXC MMA','Wheatland, CA'),event('FXC MMA','Pleasanton, CA')),false);
  assert.equal(sameRegionalEvent(event('Fury FC 126'),{...event('Fury FC 126'),date:'2026-12-13'}),false);
  assert.equal(sameRegionalEvent(event('Alpha 12','Houston, TX','Alpha'),event('Beta 12','Houston, TX','Beta')),false);
  assert.equal(sameRegionalEvent(event('Alpha 12: Fight Night','Houston, TX','Alpha'),event('Alpha 12','Houston, TX','Alpha')),true);
  console.log('Event identity: 16 regression cases passed');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href&&process.argv.includes('--self-test'))selfTest();
