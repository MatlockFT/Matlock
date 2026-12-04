import { key } from './ufc.mjs';

// Reviewed against the committed Matchmaker UFC profile history, stable UFCStats
// fighter directory IDs and matching fight-result mirror IDs. Never infer a
// new same-name fight from weight class alone.
const reviewed = new Map([
  ['20d74ed23d3e9b3a', '294aa73dbf37d281'],
  ['fc9168fd102e2e66', '294aa73dbf37d281'],
  ['668a44403a130043', '294aa73dbf37d281'],
  ['b6a87389bdc36a00', '294aa73dbf37d281'],
  ['1a635a5e4551e7d5', '294aa73dbf37d281'],
  ['94541dd979e0b4bd', '294aa73dbf37d281'],
  ['c3af2b6ab1262fef', '294aa73dbf37d281'],
  ['b381dc272b32ce03', '294aa73dbf37d281'],
  ['55bf7f19a132e0fc', '294aa73dbf37d281'],
  ['dbb5d682a2d7f584', '294aa73dbf37d281'],
  ['1a2d13834696c4ab', '294aa73dbf37d281'],
  ['57ff0eb2351979c4', '294aa73dbf37d281'],
  ['6ecfa439ef900bcc', '12ebd7d157e91701'],
  ['bde635a4f345bc3e', '12ebd7d157e91701'],
  ['77992b8727382373', '12ebd7d157e91701'],
  ['539732694ab2c8d6', '12ebd7d157e91701'],
  ['9124740fe7816d70', '12ebd7d157e91701'],
  ['d00d5ef4ae0ac01b', '12ebd7d157e91701'],
  ['38b6ef176439c39b', '12ebd7d157e91701'],
  ['226884e46a10865d', '12ebd7d157e91701'],
  ['9039762cb9f4abdb', '12ebd7d157e91701'],
  ['fefa96b6d939ffea', '12ebd7d157e91701'],
  ['bb1ac382e0277b3f', '12ebd7d157e91701'],
  ['041f9b7dd3542fa6', '4419acb81e6f0ea4']
]);

export const fightSourceId = value => String(value || '').match(/(?:fight-details\/)?([a-f0-9]{16})$/i)?.[1]?.toLowerCase() || '';

export function resolveFightSide(name, fightId, idsByName) {
  const candidates = [...new Set(idsByName.get(key(name)) || [])];
  const verified = reviewed.get(fightSourceId(fightId));
  if (verified && candidates.includes(verified)) return verified;
  return candidates.length === 1 ? candidates[0] : null;
}

export function reviewedRosterIdentity(fighter, idsByName) {
  const candidates = [...new Set(idsByName.get(key(fighter.name)) || [])];
  if (fighter.id === 'bruno-silva' &&
      fighter.source === 'https://www.ufc.com/athlete/bruno-silva' &&
      fighter.division === 'Flyweight' && candidates.includes('294aa73dbf37d281')) return '294aa73dbf37d281';
  return null;
}

export const isAmbiguousName = (name, idsByName) =>
  new Set(idsByName.get(key(name)) || []).size > 1;
