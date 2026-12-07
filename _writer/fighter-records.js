/* Shared record rules for Writer and the fighter-directory build. */
const writerFighterRecords = (function createFighterRecords(){
  const clean=value=>String(value??'').trim();
  function competition(fight){
    const event=clean(fight?.event||fight?.eventName||fight?.promotion);
    if(/\b(?:DWCS|DWTNCS|Contender Series|Dana White['’]s Contender|Road to UFC)\b/i.test(event)&&!/^UFC (?:\d+|Fight Night|on (?:ESPN|ABC|Fox))\b/i.test(event))return 'other';
    if(/\b(?:The Ultimate Fighter|TUF)\b/i.test(event)){
      if(/\b(?:Finale|Final)\b/i.test(event))return 'ufc';
      if(!/^UFC (?:\d+|Fight Night|on (?:ESPN|ABC|Fox))\b/i.test(event))return 'exhibition';
    }
    if(fight?.competitionClass)return clean(fight.competitionClass).toLowerCase();
    return /^(?:UFC\b|Noche UFC\b)/i.test(event)?'ufc':event?'other':'unknown';
  }
  function outcome(fight){
    const r=clean(fight?.result).toUpperCase().replace(/[\s\/.-]+/g,'');
    if(/^(?:NC|NOCONTEST)$/.test(r)||/\bno contest\b/i.test(clean(fight?.method)))return 'NC';
    return ({W:'W',WIN:'W',L:'L',LOSS:'L',D:'D',DRAW:'D'})[r]||'';
  }
  function parse(value){
    const m=clean(value).match(/^(\d+)\s*[-–]\s*(\d+)(?:\s*[-–]\s*(\d+))?(?:\s*\(\s*(\d+)\s*NC\s*\))?$/i);
    return m?[+m[1],+m[2],+(m[3]||0),+(m[4]||0)]:null;
  }
  const format=a=>a.slice(0,3).join('-')+(a[3]?' ('+a[3]+' NC)':'');
  function record(history,classes=null){
    const counts=[0,0,0,0],seen=new Set();
    let known=0;
    for(const fight of history||[]){
      if(classes&&!classes.has(competition(fight)))continue;
      const r=outcome(fight),i=['W','L','D','NC'].indexOf(r);if(i<0)continue;
      const id=clean(fight.fightId)||clean(fight.sourceUrl).match(/\/fight-details\/([a-f0-9]{16})(?:[/?#]|$)/i)?.[1];
      if(id&&seen.has(id))continue;
      if(id)seen.add(id);
      counts[i]++;known++;
    }
    return known?format(counts):'';
  }
  function subtract(overall,inside){
    const a=parse(overall),b=parse(inside);if(!a||!b)return '';
    const delta=a.map((v,i)=>v-b[i]);
    return delta.some(x=>x<0)?'':format(delta);
  }
  return {competition,outcome,parse,format,record,subtract};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = writerFighterRecords;
