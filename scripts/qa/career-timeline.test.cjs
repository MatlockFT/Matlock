const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.resolve(__dirname,'../../assets/fighter-history.js'),'utf8');
function fixture(){
  const roots=[];
  const document={addEventListener(){},querySelectorAll(){return roots}};
  const window={addEventListener(){}};
  const ctx={document,window,URL};
  vm.runInNewContext(source.replace(/\}\)\(\);\s*$/,'window.test = {buildFighterIndex, fighterKey, report, validId, enhance};})();'),ctx);
  return {ctx,api:window.test};
}
test('aliases resolve only to one fighter and no unverified name overrides an ID',()=>{
 const {api}=fixture();
 const a={id:'master-FTR-1000',name:'Name A'},b={id:'master-FTR-1001',name:'Name B'};
 const idx=api.buildFighterIndex({'Name-A':a,'Name A':b});
 assert.equal(idx.get('namea'),null);
 assert.equal(idx.get('nameb').id,b.id);
 assert.equal(api.validId('unknown'),false);
 assert.ok(api.validId(a.id));
 assert.ok(api.validId('master-JUDGEFTR-0123456789abcdef0123'));
 assert.equal(api.report('fighter',a.id),'https://members.mmamatlock.com/referee-report?view=fighter&id=master-FTR-1000#ob-fighter-timeline');
 assert.equal(api.report('bout','master-BOUT-0031'),'https://members.mmamatlock.com/referee-report?view=bout&id=master-BOUT-0031');
});
test('a missing feed leaves article content untouched',async()=>{
 const {ctx,api}=fixture();
 ctx.fetch=async(url,options)=>{
   assert.equal(options.credentials,'omit');
   assert.equal(url,'https://members.mmamatlock.com/api/public/career-timelines');
   return {ok:false};
 };
 const nodes=[{matches:()=>false,closest:()=>null,querySelector:()=>null,textContent:'Name'}];
 await api.enhance({isConnected:true,querySelectorAll:()=>nodes});
 assert.equal(nodes[0].textContent,'Name');
});
