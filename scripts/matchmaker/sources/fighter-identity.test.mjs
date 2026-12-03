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
