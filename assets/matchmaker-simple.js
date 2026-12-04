(async function () {
  'use strict';

  const root = document.querySelector('[data-matchmaker-simple]');
  if (!root) return;

  const $ = selector => root.querySelector(selector);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const safeUrl = value => {
    try {
      const url = new URL(value, location.origin);
      return ['http:', 'https:'].includes(url.protocol) ? esc(url.href) : '';
    } catch {
      return '';
    }
  };

  const labels = ['BEST FIT', 'ALSO MAKES SENSE', 'ANOTHER OPTION'];
  let events;

  function status(message) {
    const node = $('[data-mm-status]');
    if (!node) return;
    node.textContent = message;
    node.hidden = !message;
  }

  function rankText(rank) {
    return rank === 0 ? 'Champion' : rank == null ? 'Unranked' : `#${rank}`;
  }

  function placeholder(className) {
    return `<span class="${className} mm-simple-placeholder" aria-hidden="true"><svg viewBox="0 0 160 180"><ellipse cx="80" cy="57" rx="28" ry="35"/><path d="M22 180v-42q0-29 34-38l24 14 24-14q34 9 34 38v42z"/></svg></span>`;
  }

  function photo(fighter, className, width, height) {
    const src = fighter.image && safeUrl(fighter.image);
    if (!src) return placeholder(className);
    return `<img class="${className}" src="${src}" alt="" width="${width}" height="${height}" loading="lazy" decoding="async" onerror="this.hidden=true">`;
  }

  function resultText(value) {
    if (value === 'W') return 'WIN';
    if (value === 'L') return 'LOSS';
    if (value === 'D') return 'DRAW';
    if (value === 'NC') return 'NO CONTEST';
    return String(value || 'RESULT');
  }

  function opponentRow(opponent, index) {
    return `
      <li class="mm-simple-match${index === 0 ? ' is-primary' : ''}">
        <span class="mm-simple-match-order">0${index + 1}</span>
        <span class="mm-simple-opponent-slot" aria-hidden="true">${photo(opponent, 'mm-simple-opponent-photo', 58, 68)}</span>
        <div class="mm-simple-match-copy">
          <small>${labels[index]}</small>
          <strong>${esc(opponent.name)}</strong>
          <span>${esc(opponent.record || '—')} · ${esc(rankText(opponent.rank))}</span>
        </div>
      </li>`;
  }

  function fighterCard(fighter) {
    const matchups = !fighter.historyVerified
      ? '<li class="mm-simple-no-match">Prior-opponent history is still being verified for this fighter.</li>'
      : fighter.opponents.length
        ? fighter.opponents.map(opponentRow).join('')
        : '<li class="mm-simple-no-match">No clear available matchup right now.</li>';

    return `
      <article class="mm-simple-file">
        <span class="mm-simple-pin" aria-hidden="true"></span>
        <header class="mm-simple-fighter-head">
          <span class="mm-simple-fighter-slot" aria-hidden="true">${photo(fighter, 'mm-simple-fighter-photo', 116, 132)}</span>
          <div>
            <p class="mm-simple-result mm-simple-result-${esc(String(fighter.result || '').toLowerCase())}">${esc(resultText(fighter.result))}</p>
            <h2>${esc(fighter.name)}</h2>
            <p class="mm-simple-fighter-meta">${esc(fighter.record || '—')} · ${esc(rankText(fighter.rank))}</p>
            <p class="mm-simple-division">${esc(fighter.division)}</p>
          </div>
        </header>
        <div class="mm-simple-next-label"><span>Next plausible matchups</span></div>
        <ol class="mm-simple-matches">${matchups}</ol>
      </article>`;
  }

  function renderEvent(id) {
    const event = events.find(item => item.id === id) || events[0];
    if (!event) return;

    $('[data-mm-event]').value = event.id;
    $('[data-mm-event-name]').textContent = event.title || 'Completed UFC event';
    $('[data-mm-event-date]').textContent = event.date || '—';
    const source = $('[data-mm-event-source]');
    if (source && event.source) source.href = safeUrl(event.source);

    $('[data-mm-grid]').innerHTML = event.cards.map(fighterCard).join('') || '<p class="mm-simple-empty">No active fighters found for this event.</p>';
    $('[data-mm-count]').textContent = `${event.cards.length} FIGHTERS`;

    const url = new URL(location.href);
    url.searchParams.set('event', event.id);
    history.replaceState(null, '', url);
  }

  async function load() {
    const response = await fetch(root.dataset.feed);
    if (!response.ok) throw new Error(`Matchmaker feed ${response.status}`);
    ({ events } = await response.json());
    if (!Array.isArray(events) || !events.length || events.some(event => !Array.isArray(event.cards))) {
      throw new Error('Invalid Matchmaker data');
    }

    const select = $('[data-mm-event]');
    select.innerHTML = events.map(event => `<option value="${esc(event.id)}">${esc(event.title)} · ${esc(event.date)}</option>`).join('');
    select.addEventListener('change', () => renderEvent(select.value));

    const requested = new URL(location.href).searchParams.get('event');
    renderEvent(requested);
    root.querySelector('[data-mm-app]').hidden = false;
    status('');
  }

  try {
    await load();
  } catch (error) {
    console.error(error);
    status('Matchup recommendations are temporarily unavailable.');
  }
})();
