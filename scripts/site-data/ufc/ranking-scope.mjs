// Presentation-only contract for the single generated standings snapshot.
// Version 4 is the existing legacy Global order with a filtered UFC view.
// Version 5 uses independently calculated UFC and Global projections from
// the same approved master generation; do not substitute filtered Global.
export function scopeCompatibility(snapshot) {
  if (snapshot.version === 4) return 'legacy-v4';
  const p = snapshot.scopeProjection;
  if (snapshot.version !== 5 || !p || p.mode !== 'independent' ||
      !Number.isInteger(p.generation) || p.generation < 1 ||
      !/^[a-f0-9]{64}$/.test(p.sourceSha256 || '') ||
      typeof p.methodVersion !== 'string' || !p.methodVersion.trim() ||
      p.cutoff !== snapshot.latestResultDate ||
      !Array.isArray(snapshot.divisions) || !Array.isArray(snapshot.ufcDivisions)) {
    throw new Error('Invalid independent ranking snapshot provenance or scope');
  }
  return 'independent-v5:' + p.methodVersion;
}

export function scopeDivisions(snapshot, scope) {
  if (!['ufc','global'].includes(scope)) throw new Error('Unknown ranking scope');
  const compatibility = scopeCompatibility(snapshot);
  if (!Array.isArray(snapshot.divisions)) throw new Error('Missing Global divisions');
  const legacy = compatibility === 'legacy-v4';
  const source = !legacy && scope === 'ufc' ? snapshot.ufcDivisions : snapshot.divisions;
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
    if (legacy && scope === 'ufc') {
      return {...d,ranked:ranked.filter(f => f.promotion === 'UFC').map((f,i) => ({...f,rank:i+1})),
        unranked:unranked.filter(f => f.promotion === 'UFC')};
    }
    return {...d,ranked,unranked};
  });
}
