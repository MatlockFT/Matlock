/* Canonical Codec comparison markup. Shared by Writer and opponent refresh.
   The existing saved fighter configurations supply every statistic. */
function createWriterComparisonGraphics(escapeHtml) {
  // Existing source snapshots sometimes contain literal HTML entities in
  // display strings. Decode only the small text-entity vocabulary and escape
  // again for output. Never modify the canonical config or interpret markup.
  const attr = input => escapeHtml(String(input ?? ''));
  const display = input => String(input ?? '').replace(
    /&(?:amp;)*(#0*39|#x0*27|apos|#0*34|#x0*22|quot|#0*38|#x0*26|amp|#0*160|#x0*a0|nbsp|lt|gt);/gi,
    (_whole, entity) => {
      const key = entity.toLowerCase();
      if (key.startsWith('#')) return String.fromCodePoint(key[1] === 'x' ? parseInt(key.slice(2), 16) : Number(key.slice(1)));
      return {apos:"'",quot:'"',amp:'&',nbsp:'\u00a0',lt:'<',gt:'>'}[key];
    });
  const esc = input => attr(display(input));
  const value = input => String(input ?? '').trim() || '—';
  const name = (input, side) => String(input || '').trim() || (side === 'a' ? 'Fighter A' : 'Fighter B');
  function rank(input) {
    const n = String(input ?? '').trim().replace(/^#/, '').toUpperCase();
    return /^(?:[1-9]|1[0-5]|C)$/.test(n)
      ? '<small class="codec-rank" title="UFC Meta ranking">' + (n === 'C' ? 'CHAMP' : '#' + n) + '</small>'
      : '';
  }
  function row(label, a, b, extraA = '', extraB = '') {
    return '<div class="codec-row"><div class="codec-reading codec-side-a"><strong>' + esc(value(a)) + '</strong>' +
      (extraA ? '<small>' + esc(extraA) + '</small>' : '') + '</div><span class="codec-metric">' + esc(label) +
      '</span><div class="codec-reading codec-side-b"><strong>' + esc(value(b)) + '</strong>' +
      (extraB ? '<small>' + esc(extraB) + '</small>' : '') + '</div></div>';
  }
  const rows = values => values.map(item => row(item.label, item.a, item.b)).join('');
  const title = label => '<div class="codec-title">' + esc(label) + '</div>';
  const group = (label, content) => content ? '<div class="codec-group"><div class="codec-group-title">' + esc(label) + '</div>' + content + '</div>' : '';
  function identity(side, fighter, portrait) {
    const fighterName = name(fighter.name, side);
    const image = String(fighter.image || '').trim();
    let picture = '';
    if (portrait) {
      const p = fighter.portrait || {x:50,y:50,zoom:100};
      const initials = display(fighterName).split(/\s+/).filter(Boolean).slice(0, 2).map(word => [...word][0] || '').join('').toUpperCase();
      picture = '<div class="codec-portrait" data-portrait-side="' + side + '">' +
        (image ? '<img data-portrait-source src="' + attr(image) + '" alt="' + esc(fighterName) +
          '" data-portrait-x="' + esc(p.x) + '" data-portrait-y="' + esc(p.y) + '" data-portrait-zoom="' + esc(p.zoom) + '">'
          : '<span class="codec-initials" aria-hidden="true">' + esc(initials) + '</span>') + '</div>';
    }
    return '<div class="codec-identity codec-side-' + side + '">' + picture +
      '<div class="codec-identity-text"><strong class="codec-name">' + esc(fighterName) + '</strong>' + rank(fighter.rank) +
      (fighter.division ? '<small class="codec-division">' + esc(fighter.division) + '</small>' : '') + '</div></div>';
  }
  function oddsReading(side, fighter) {
    return '<div class="codec-quick-reading" data-live-odds-side="' + side +
      '" data-live-odds-fighter="' + esc(fighter.name || '') + '" data-live-odds-state="pending"><strong data-live-odds-value>' +
      esc(value(fighter.odds)) + '</strong></div>';
  }
  function lastFive(fighter) {
    return '<div class="codec-quick-reading"><strong data-last-five-record>' + esc(value(fighter.last5)) + '</strong></div>';
  }
  function quickRow(label, a, b) {
    return '<div class="codec-row codec-quick-row"><div class="codec-reading codec-side-a">' + a + '</div><span class="codec-metric">' +
      esc(label) + '</span><div class="codec-reading codec-side-b">' + b + '</div></div>';
  }
  function recentColumn(side, fighter, recent) {
    const fights = recent.map(item => {
      const result = String(item.result || '').trim().toUpperCase();
      const state = result === 'W' ? 'win' : result === 'L' ? 'loss' : 'other';
      return '<div class="codec-form-entry"><span class="codec-outcome" data-outcome="' + state + '">' +
        esc(value(result)) + '</span><div><strong>' + esc(value(item.opponent)) + '</strong>' +
        (item.display ? '<small>' + esc(item.display) + '</small>' : '') + '</div></div>';
    }).join('');
    return '<div class="codec-form-column codec-side-' + side + '"><div class="codec-form-name">' +
      esc(name(fighter.name, side)) + '</div>' + (fights || '<div class="codec-no-form">—</div>') + '</div>';
  }
  const contextStart = '<!-- codec-opponent-context:start -->';
  const contextEnd = '<!-- codec-opponent-context:end -->';
  function opponentContext(config) {
    const a = config.a || {}, b = config.b || {};
    const opponents = a.opponentsRecord || b.opponentsRecord || a.opponentsPct || b.opponentsPct
      ? row('Opponents combined record', a.opponentsRecord, b.opponentsRecord, a.opponentsPct, b.opponentsPct)
      : '';
    const qa = Number.isFinite(a.opponentQuality?.score) ? a.opponentQuality : null;
    const qb = Number.isFinite(b.opponentQuality?.score) ? b.opponentQuality : null;
    const detail = q => Number.isFinite(q?.recent6) ? 'Recent 6: ' + q.recent6.toFixed(1) : '';
    const quality = qa || qb ? row('Opponent quality / 100', qa?.score.toFixed(1), qb?.score.toFixed(1), detail(qa), detail(qb)) : '';
    return contextStart + group('Opposition', opponents + quality) + contextEnd;
  }
  function replaceOpponentContext(section, config) {
    const start = section.indexOf(contextStart), end = section.indexOf(contextEnd);
    if (start < 0 || end < start || section.indexOf(contextStart, start + contextStart.length) !== -1 ||
      section.indexOf(contextEnd, end + contextEnd.length) !== -1) throw new Error('Invalid Codec opponent context');
    const encoded = encodeURIComponent(JSON.stringify(config));
    return (section.slice(0, start) + opponentContext(config) + section.slice(end + contextEnd.length))
      .replace(/data-writer-config="[^"]*"/, 'data-writer-config="' + encoded + '"');
  }
  function stats(config, normalizedRows) {
    const a = { name: config.fighterA, rank: config.rankA };
    const b = { name: config.fighterB, rank: config.rankB };
    return '<div class="codec-comparison codec-stats" role="group" aria-label="Fight Stats">' +
      title('Fight Stats') + '<div class="codec-identities">' + identity('a', a, false) + identity('b', b, false) + '</div>' +
      group('Striking', rows(normalizedRows.slice(0, 4))) + group('Grappling', rows(normalizedRows.slice(4, 8))) +
      group('Additional statistics', rows(normalizedRows.slice(8))) + '</div>';
  }
  function tale(config, normalizedRows, recentA, recentB) {
    const a = config.a || {}, b = config.b || {};
    const eventDate = String(config.eventDate || a.source?.bookingDate || b.source?.bookingDate || '').trim();
    return '<div class="codec-comparison codec-tale" role="group" aria-label="Tale of the Tape" data-live-odds-matchup data-live-odds-fighter-a="' +
      esc(a.name || '') + '" data-live-odds-fighter-b="' + esc(b.name || '') + '" data-live-odds-event-date="' + esc(eventDate) + '">' +
      title('Tale of the Tape') + '<div class="codec-identities">' + identity('a', a, true) + identity('b', b, true) + '</div>' +
      '<div class="codec-quick">' + quickRow('Moneyline', oddsReading('a', a), oddsReading('b', b)) +
      quickRow('Last 5', lastFive(a), lastFive(b)) + '</div>' +
      '<div class="codec-data">' + rows(normalizedRows) + '</div>' +
      (recentA.length || recentB.length ? group('Recent form', '<div class="codec-form-grid">' +
        recentColumn('a', a, recentA) + recentColumn('b', b, recentB) + '</div>') : '') +
      opponentContext(config) + '</div>';
  }
  function pick(config) {
    const fighter = String(config.fighter || '').trim();
    const method = String(config.method || '').trim();
    const round = String(config.round || '').trim();
    const note = String(config.note || '').trim();
    const details = (method ? '<span data-article-pick-method>' + esc(method) + '</span>' : '') +
      (method && round ? '<span class="codec-pick-separator" aria-hidden="true">·</span>' : '') +
      (round ? '<span data-article-pick-round>' + esc(round) + '</span>' : '');
    return '<aside class="codec-comparison codec-pick" data-article-pick-card aria-label="Matlock&#39;s Pick">' +
      title("Matlock's Pick") + '<div class="codec-pick-main"><strong class="codec-pick-fighter" data-article-pick-fighter>' +
      esc(fighter) + '</strong>' +
      (details ? '<div class="codec-pick-detail" data-article-pick-detail>' + details + '</div>' : '') +
      '</div>' + (note ? '<div class="codec-pick-note">' + esc(note) + '</div>' : '') + '</aside>';
  }
  return { stats, tale, pick, opponentContext, replaceOpponentContext };
}
if (typeof module !== 'undefined' && module.exports) module.exports = createWriterComparisonGraphics;
