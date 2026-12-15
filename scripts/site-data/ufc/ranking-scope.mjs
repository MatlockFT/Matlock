import {isDeepStrictEqual} from 'node:util';

// v4 filtered Global at read time. The shared v5 release materializes the same
// filter for the website, while older v5 snapshots used independent standings.
const isSharedFilter = p => p.methodVersion.startsWith('shared-ufc-filter-v');
const filterUfc = d => ({
  ...d,
  ranked:d.ranked.filter(f=>f.promotion==='UFC').map((f,i)=>({...f,rank:i+1})),
  unranked:(d.unranked||[]).filter(f=>f.promotion==='UFC')
});

export function scopeCompatibility(snapshot, scope) {
  if (!['ufc','global'].includes(scope)) throw new Error('Unknown ranking scope');
  if (snapshot.version === 4) return 'legacy-v4';
  const p = snapshot.scopeProjection;
  if (snapshot.version !== 5 || !p || !['independent','ufc-first'].includes(p.mode) ||
      !Number.isInteger(p.generation) || p.generation < 1 ||
      !/^[a-f0-9]{64}$/.test(p.sourceSha256 || '') ||
      typeof p.methodVersion !== 'string' || !p.methodVersion.trim() ||
      p.cutoff !== snapshot.latestResultDate ||
      !Array.isArray(snapshot.divisions) || !Array.isArray(snapshot.ufcDivisions)) {
    throw new Error('Invalid independent ranking snapshot provenance or scope');
  }
  if (isSharedFilter(p) && (p.mode!=='ufc-first'||!p.globalMethodVersion||p.coverage?.held!==0)) {
    throw new Error('Shared UFC filter requires a Global method and no UFC-only holds');
  }
  if (p.mode === 'ufc-first') {
    const c=p.coverage;
    if (p.globalMode!=='legacy'||!c||
        (p.globalMethodVersion!==undefined && (typeof p.globalMethodVersion!=='string'||!p.globalMethodVersion.trim()))||
        !['ranked','priorRanked','held','originalUnranked'].every(k=>Number.isInteger(c[k])&&c[k]>=0)||
        c.ranked+c.held!==c.priorRanked||c.ranked!==snapshot.ufcDivisions.reduce((n,d)=>n+d.ranked.length,0)||
        c.held+c.originalUnranked!==snapshot.ufcDivisions.reduce((n,d)=>n+(d.unranked||[]).length,0)||
        c.priorRanked!==snapshot.divisions.reduce((n,d)=>n+d.ranked.filter(f=>f.promotion==='UFC').length,0)||
        c.originalUnranked!==snapshot.divisions.reduce((n,d)=>n+(d.unranked||[]).filter(f=>f.promotion==='UFC').length,0)||
        !/^[a-f0-9]{40}$/.test(p.resultsBlob||'')||!/^[a-f0-9]{40}$/.test(p.rosterBlob||'')) {
      throw new Error('Invalid phased ranking coverage or provenance');
    }
    if (scope==='global') return p.globalMethodVersion ? 'global-v5:'+p.globalMethodVersion : 'legacy-v4';
    // A Global scoring change also changes the order inherited by this view.
    if (isSharedFilter(p)) return 'shared-ufc:'+JSON.stringify([p.globalMethodVersion,p.methodVersion]);
    return 'ufc-first-v5:'+p.methodVersion;
  }
  return 'independent-v5:' + p.methodVersion;
}

export function scopeDivisions(snapshot, scope) {
  if (!['ufc','global'].includes(scope)) throw new Error('Unknown ranking scope');
  scopeCompatibility(snapshot, scope);
  if (!Array.isArray(snapshot.divisions)) throw new Error('Missing Global divisions');
  const legacy = snapshot.version === 4;
  const source = !legacy && scope === 'ufc' ? snapshot.ufcDivisions : snapshot.divisions;
  if (!legacy && scope==='ufc' && isSharedFilter(snapshot.scopeProjection) &&
      !isDeepStrictEqual(source,snapshot.divisions.map(filterUfc))) {
    throw new Error('Shared UFC standings must exactly filter Global with contiguous ranks');
  }
  const slugs = new Set();
  return source.map(d => {
    if (!d.slug || slugs.has(d.slug) || !Array.isArray(d.ranked) ||
        !Array.isArray(d.unranked || [])) throw new Error('Invalid or duplicate division');
    slugs.add(d.slug);
    const ranked = d.ranked, unranked = d.unranked || [];
    const all = [...ranked, ...unranked];
    if (ranked.some((f,i) => f.rank !== i+1) || all.some(f => !f.id) ||
        new Set(all.map(f => f.id)).size !== all.length) {
      throw new Error('Invalid ranked identities/order in ' + d.slug);
    }
    if (!legacy && scope === 'ufc' && all.some(f => f.promotion !== 'UFC')) {
      throw new Error('Non-UFC entry in independent UFC projection');
    }
    if (legacy && scope === 'ufc') return filterUfc(d);
    return {...d,ranked,unranked};
  });
}
