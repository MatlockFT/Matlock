import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveFightSide, reviewedRosterIdentity, isAmbiguousName } from './fighter-identity.mjs';
const fly='294aa73dbf37d281', mid='12ebd7d157e91701';
const directory=new Map([['brunosilva',[fly,mid]],['alex pereira'.replace(' ',''),['e5549c82bfb5582d']]]);
test('all 23 reviewed Silva fights retain distinct IDs',()=>{
  for(const id of ["20d74ed23d3e9b3a","fc9168fd102e2e66","668a44403a130043","b6a87389bdc36a00","1a635a5e4551e7d5","94541dd979e0b4bd","c3af2b6ab1262fef","b381dc272b32ce03","55bf7f19a132e0fc","dbb5d682a2d7f584","1a2d13834696c4ab","57ff0eb2351979c4"]) assert.equal(resolveFightSide('Bruno Silva',id,directory),fly);
  for(const id of ["6ecfa439ef900bcc","bde635a4f345bc3e","77992b8727382373","539732694ab2c8d6","9124740fe7816d70","d00d5ef4ae0ac01b","38b6ef176439c39b","226884e46a10865d","9039762cb9f4abdb","fefa96b6d939ffea","bb1ac382e0277b3f"]) assert.equal(resolveFightSide('Bruno Silva',id,directory),mid);
});
test('unreviewed collision is held; unique names still resolve',()=>{
  assert.equal(resolveFightSide('Bruno Silva','0000000000000000',directory),null);
  assert.equal(resolveFightSide('Alex Pereira','226884e46a10865d',directory),'e5549c82bfb5582d');
  assert.equal(isAmbiguousName('Bruno Silva',directory),true);
});
test('reviewed roster ID requires actual profile and division',()=>{
  const fighter={id:'bruno-silva',name:'Bruno Silva',source:'https://www.ufc.com/athlete/bruno-silva',division:'Flyweight'};
  assert.equal(reviewedRosterIdentity(fighter,directory),fly);
  assert.equal(reviewedRosterIdentity({...fighter,division:'Middleweight'},directory),null);
});

// Same-name Jean Silva identities: Lord's verified fights never attach to White Bear.
test('all eight reviewed Lord fights resolve only to the featherweight identity',()=>{
  const lord='52ef95b5860fb28c', whiteBear='9211aae062b799d6';
  const ids=new Map([['jeansilva',[whiteBear,lord]]]);
  for(const id of ["034c04e480d87b8f","de1a3734be60e6a1","836a188a90e479a5","8c540eb4afe8c43e","8ef7723b6a8b45e1","54de03e04f571735","2b7883b304b3df1c","0494ebcee93e717b"]) assert.equal(resolveFightSide('Jean Silva',id,ids),lord);
  assert.equal(resolveFightSide('Jean Silva','0000000000000000',ids),null);
  assert.equal(isAmbiguousName('Jean Silva',ids),true);
  const fighter={id:'jean-silva',name:'Jean Silva',source:'https://www.ufc.com/athlete/jean-silva',division:'Featherweight'};
  assert.equal(reviewedRosterIdentity(fighter,ids),lord);
  assert.equal(reviewedRosterIdentity({...fighter,source:'https://www.ufc.com/athlete/other-jean-silva'},ids),null);
  assert.equal(reviewedRosterIdentity({...fighter,division:'Heavyweight'},ids),null);
});

import { canonicalizeWriterMirrorRows } from './ufcstats.mjs';

const canonicalEvent='Noche UFC: Lopes vs. Silva';
const aliasEvent='UFC Fight Night: Lopes vs. Silva';
const canonicalResult={EVENT:canonicalEvent,BOUT:'Diego Lopes vs. Jean Silva',OUTCOME:'W/L',ROUND:'2',TIME:'4:48',URL:'http://ufcstats.com/fight-details/de1a3734be60e6a1'};
const aliasResult={...canonicalResult,EVENT:aliasEvent};
const sampleRows=[{EVENT:canonicalEvent,BOUT:canonicalResult.BOUT,ROUND:'Round 1',FIGHTER:'Jean Silva','SIG.STR.':'10 of 20'},{EVENT:canonicalEvent,BOUT:canonicalResult.BOUT,ROUND:'Round 1',FIGHTER:'Diego Lopes','SIG.STR.':'43 of 77'}];
const aliasRows=sampleRows.map(row=>({...row,EVENT:aliasEvent}));
const eventDates=new Map([['nocheufclopesvssilva','2025-09-13']]);
test('mirror aliases count one dated bout and one set of round statistics',()=>{
  const output=canonicalizeWriterMirrorRows([aliasResult,canonicalResult],[...aliasRows,...sampleRows],eventDates);
  assert.deepEqual(output.fightRows,[canonicalResult]);
  assert.deepEqual(output.statRows,sampleRows);
  assert.equal(output.duplicateFightRows,1);
  assert.equal(output.duplicateStatGroups,1);
});
test('stats under an alternate event name attach to the dated result',()=>{
  const output=canonicalizeWriterMirrorRows([canonicalResult,aliasResult],aliasRows,eventDates);
  assert.deepEqual(output.statRows,sampleRows);
});
test('different fight IDs remain separate, and conflicting aliases are rejected',()=>{
  const other={...canonicalResult,EVENT:'UFC 400',URL:'http://ufcstats.com/fight-details/1234567890abcdef'};
  assert.equal(canonicalizeWriterMirrorRows([canonicalResult,other],sampleRows,eventDates).fightRows.length,2);
  assert.throws(()=>canonicalizeWriterMirrorRows([canonicalResult,{...aliasResult,OUTCOME:'L/W'}],[],eventDates),/Conflicting result aliases/);
  assert.throws(()=>canonicalizeWriterMirrorRows([canonicalResult,aliasResult],[...sampleRows,{...aliasRows[0],'SIG.STR.':'11 of 20'},aliasRows[1]],eventDates),/Conflicting round-stat aliases/);
});
