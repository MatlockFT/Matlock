(() => {
  const DATA_URL = '/assets/data/fighter-histories.json';
  const ROOT_SELECTORS = ['#article-content', '[data-preview-content]'];
  const enhanced = new WeakSet();
  const DATA_CACHE_MS = 60 * 1000;
  let dataPromise = null;
  let dataFetchedAt = 0;
  let latestFighters = {};
  let activeTrigger = null;
  let closeTimer = 0;
  let panel = null;
  let currentEntry = null;

  const escapeHtml = value => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  // Names supplied by Writer/Markdown/HTML may differ in apostrophes,
  // typographic quotes, accents and spacing (e.g. "Ode Osbourne"
  // versus "Ode' Osbourne"). Match by a canonical form.
  const fighterKey = value => String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u02bb\u02bc]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .toLowerCase();

  function buildFighterIndex(fighters) {
    const index = new Map();
    Object.entries(fighters).forEach(([key, entry]) => {
      if (!entry || typeof entry !== 'object') return;
      [key, entry.name, entry.slug].forEach(value => {
        const alias = fighterKey(value);
        if (alias && !index.has(alias)) index.set(alias, entry);
      });
    });
    return index;
  }

  // Refresh the large shared timeline file periodically. Do not pin the first
  // response for the lifetime of an open Writer tab, since histories are edited
  // on GitHub while the editor may remain open for hours.
  function loadData() {
    if (!dataPromise || Date.now() - dataFetchedAt >= DATA_CACHE_MS) {
      dataFetchedAt = Date.now();
      dataPromise = fetch(DATA_URL + '?updated=' + dataFetchedAt, {
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      })
        .then(response => {
          if (!response.ok) throw new Error('Fighter history data unavailable.');
          return response.json();
        })
        .then(payload => {
          if (!payload?.fighters || typeof payload.fighters !== 'object') {
            throw new Error('Invalid fighter history data.');
          }
          latestFighters = payload.fighters;
          return latestFighters;
        })
        .catch(() => latestFighters);
    }
    return dataPromise;
  }

  function ensurePanel() {
    if (panel?.isConnected) return panel;

    panel = document.createElement('aside');
    panel.className = 'fighter-history-popover';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Fighter career timeline');
    panel.innerHTML = [
      '<div class="fighter-history-popover-head">',
        '<div>',
          '<span class="fighter-history-kicker">CAREER TIMELINE</span>',
          '<strong data-fighter-history-name></strong>',
          '<small data-fighter-history-record></small>',
        '</div>',
        '<button type="button" class="fighter-history-close" data-fighter-history-close aria-label="Close career timeline">×</button>',
      '</div>',
      '<div class="fighter-history-popover-body">',
        '<ol class="fighter-history-list" data-fighter-history-list></ol>',
        '<section class="fighter-history-detail" data-fighter-history-detail aria-live="polite">',
          '<span class="fighter-history-detail-date" data-fighter-history-detail-date></span>',
          '<h4 data-fighter-history-detail-title>Career detail</h4>',
          '<p data-fighter-history-detail-copy>Hover or tap a timeline item to read more.</p>',
          '<a class="fighter-history-source" data-fighter-history-source hidden target="_blank" rel="noopener noreferrer">',
            '<span class="fighter-history-source-copy"><span class="fighter-history-source-kicker">Read source</span><span class="fighter-history-source-title" data-fighter-history-source-title></span></span>',
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3h7v7M21 3l-10 10M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5"/></svg>',
          '</a>',
        '</section>',
      '</div>'
    ].join('');

    document.body.appendChild(panel);

    panel.addEventListener('mouseenter', cancelClose);
    panel.addEventListener('mouseleave', scheduleClose);
    panel.querySelector('[data-fighter-history-close]')?.addEventListener('click', closePanel);

    panel.addEventListener('pointerover', event => {
      const item = event.target.closest('[data-fighter-history-item]');
      if (!item || !panel.contains(item)) return;
      selectItem(Number(item.dataset.fighterHistoryItem || 0));
    });

    panel.addEventListener('focusin', event => {
      cancelClose();
      const item = event.target.closest('[data-fighter-history-item]');
      if (!item || !panel.contains(item)) return;
      selectItem(Number(item.dataset.fighterHistoryItem || 0));
    });

    panel.addEventListener('click', event => {
      const item = event.target.closest('[data-fighter-history-item]');
      if (!item || !panel.contains(item)) return;
      event.preventDefault();
      selectItem(Number(item.dataset.fighterHistoryItem || 0));
    });

    return panel;
  }

  function timelineSortKey(item, index) {
    const raw = String(item?.date || '').trim();
    const lower = raw.toLowerCase();
    if (/current camp|current camps/.test(lower)) return 90000000 + index;
    if (item?.kind === 'upcoming' || /upcoming/.test(lower)) return 99000000 + index;
    const year = raw.match(/(?:19|20)\d{2}/);
    if (year) {
      const y = Number(year[0]);
      const months = {jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,sept:9,oct:10,nov:11,dec:12};
      const monthToken = raw.toLowerCase().match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)/)?.[1] || '';
      const month = months[monthToken] || 0;
      const day = Number(raw.match(/\b(\d{1,2})(?:,|\s+\d{4})/)?.[1] || 0);
      return y * 10000 + month * 100 + day;
    }
    if (/childhood|youth|age\s+\d+|amateur|early career|pre-pro|professional career|regional career|grappling career|training partnership/.test(lower)) {
      return 1000 + index;
    }
    if (/pre-ufc/.test(lower)) return 1500 + index;
    return 2000 + index;
  }

  function orderedItems(entry) {
    return (entry.items || []).map((item, index) => ({ item, index }))
      .sort((a, b) => timelineSortKey(a.item, a.index) - timelineSortKey(b.item, b.index))
      .map(({ item }) => item);
  }

  function renderPanel(entry) {
    const shell = ensurePanel();
    const sortedEntry = { ...entry, items: orderedItems(entry) };
    currentEntry = sortedEntry;

    shell.querySelector('[data-fighter-history-name]').textContent = entry.name || '';
    shell.querySelector('[data-fighter-history-record]').textContent = entry.record ? entry.record + ' professional record' : '';

    const list = shell.querySelector('[data-fighter-history-list]');
    list.innerHTML = (sortedEntry.items || []).map((item, index) => {
      const kind = escapeHtml(item.kind || 'note');
      return '<li>' +
        '<button type="button" class="fighter-history-item" data-fighter-history-item="' + index + '" data-kind="' + kind + '" style="--fighter-history-index:' + index + '">' +
          '<span class="fighter-history-dot" aria-hidden="true"></span>' +
          '<span class="fighter-history-item-copy">' +
            '<span class="fighter-history-date">' + escapeHtml(item.date || '') + '</span>' +
            '<strong>' + escapeHtml(item.label || '') + '</strong>' +
          '</span>' +
        '</button>' +
      '</li>';
    }).join('');

    selectItem(0);
  }

  function selectItem(index) {
    if (!currentEntry || !panel) return;
    const item = currentEntry.items?.[index];
    if (!item) return;

    panel.querySelectorAll('[data-fighter-history-item]').forEach((node, nodeIndex) => {
      const selected = nodeIndex === index;
      node.classList.toggle('is-active', selected);
      node.setAttribute('aria-current', selected ? 'true' : 'false');
    });

    const detail = panel.querySelector('[data-fighter-history-detail]');
    detail.dataset.kind = item.kind || 'note';
    panel.querySelector('[data-fighter-history-detail-date]').textContent = item.date || '';
    panel.querySelector('[data-fighter-history-detail-title]').textContent = item.label || '';
    panel.querySelector('[data-fighter-history-detail-copy]').textContent = item.detail || '';

    const source = panel.querySelector('[data-fighter-history-source]');
    if (item.source) {
      source.href = item.source;
      source.querySelector('[data-fighter-history-source-title]').textContent = item.sourceLabel || 'Original source';
      source.setAttribute('aria-label', 'Read source: ' + (item.sourceLabel || 'Original source') + ' (opens in a new tab)');
      source.hidden = false;
    } else {
      source.hidden = true;
      source.removeAttribute('href');
    }

    detail.scrollTop = 0;
  }

  function positionPanel(trigger) {
    if (!panel || panel.hidden || !trigger?.isConnected) return;
    const rect = trigger.getBoundingClientRect();
    const margin = 12;
    const gap = 8;
    const width = Math.min(820, window.innerWidth - margin * 2);
    panel.style.width = width + 'px';

    panel.style.left = margin + 'px';
    panel.style.top = margin + 'px';

    const measured = panel.getBoundingClientRect();
    let left = Math.max(margin, Math.min(rect.left, window.innerWidth - measured.width - margin));
    let top = rect.bottom + gap;

    if (top + measured.height > window.innerHeight - margin && rect.top - measured.height - gap >= margin) {
      top = rect.top - measured.height - gap;
    } else {
      top = Math.max(margin, Math.min(top, window.innerHeight - measured.height - margin));
    }

    panel.dataset.placement = top < rect.top ? 'above' : 'below';
    panel.style.left = Math.round(left) + 'px';
    panel.style.top = Math.round(top) + 'px';
  }

  function cancelClose() {
    window.clearTimeout(closeTimer);
    closeTimer = 0;
  }

  function scheduleClose() {
    cancelClose();
    closeTimer = window.setTimeout(closePanel, 180);
  }

  function openPanel(trigger, entry) {
    cancelClose();
    activeTrigger = trigger;
    // Buttons created before a timeline update should show the newest loaded
    // entry, not the older object originally captured by their event handlers.
    const current = latestFighters[entry.name] || entry;
    renderPanel(current);
    const previewFrame = trigger.closest('[data-preview-frame]');
    panel.classList.toggle('is-preview-dark', previewFrame?.dataset.previewTheme === 'dark');
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => positionPanel(trigger));

    // Refresh when the cache is due. Replace the panel only if the source data
    // changed, so an ordinary mouse-over doesn't reset the selected milestone.
    loadData().then(fighters => {
      if (activeTrigger !== trigger || panel?.hidden) return;
      const fresh = fighters[entry.name] || buildFighterIndex(fighters).get(fighterKey(entry.name));
      if (!fresh) return;
      const changed = fresh.record !== currentEntry?.record ||
        JSON.stringify(orderedItems(fresh)) !== JSON.stringify(currentEntry?.items);
      if (changed) {
        renderPanel(fresh);
        requestAnimationFrame(() => positionPanel(trigger));
      }
    });
  }

  function closePanel() {
    cancelClose();
    if (activeTrigger) activeTrigger.setAttribute('aria-expanded', 'false');
    activeTrigger = null;
    currentEntry = null;
    if (panel) panel.hidden = true;
  }

  function makeTrigger(strong, entry) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'fighter-history-trigger';
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-label', (entry.name || strong.textContent.trim()) + ' career timeline');
    button.innerHTML = strong.innerHTML;

    strong.replaceWith(button);
    enhanced.add(button);

    const supportsHover = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    button.addEventListener('mouseenter', () => {
      if (supportsHover()) openPanel(button, entry);
    });
    button.addEventListener('mouseleave', scheduleClose);
    button.addEventListener('focus', () => {
      if (supportsHover() && button.matches(':focus-visible')) openPanel(button, entry);
    });
    button.addEventListener('blur', scheduleClose);
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      if (!panel?.hidden && activeTrigger === button) closePanel();
      else openPanel(button, entry);
    });
  }

  async function enhance(root) {
    if (!root?.isConnected) return;
    const fighters = await loadData();
    if (!root?.isConnected) return;
    const fighterIndex = buildFighterIndex(fighters);

    root.querySelectorAll('p > strong, p strong').forEach(strong => {
      if (strong.closest('.fighter-history-trigger') || enhanced.has(strong)) return;
      const name = strong.textContent.trim();
      const entry = fighters[name] || fighterIndex.get(fighterKey(name));
      if (!entry) return;
      makeTrigger(strong, entry);
    });
  }

  function watchRoot(root) {
    if (!root || root.dataset.fighterHistoryWatched === 'true') return;
    root.dataset.fighterHistoryWatched = 'true';
    enhance(root);

    const observer = new MutationObserver(() => {
      window.clearTimeout(root._fighterHistoryTimer);
      root._fighterHistoryTimer = window.setTimeout(() => enhance(root), 40);
    });
    observer.observe(root, { childList: true, subtree: true });
  }

  function discoverRoots() {
    ROOT_SELECTORS.forEach(selector => document.querySelectorAll(selector).forEach(watchRoot));
  }

  document.addEventListener('DOMContentLoaded', discoverRoots);
  window.addEventListener('resize', () => {
    if (activeTrigger && panel && !panel.hidden) positionPanel(activeTrigger);
  });
  window.addEventListener('scroll', () => {
    if (activeTrigger && panel && !panel.hidden) positionPanel(activeTrigger);
  }, true);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closePanel();
  });
  document.addEventListener('click', event => {
    if (panel?.hidden) return;
    if (panel?.contains(event.target) || event.target.closest?.('.fighter-history-trigger')) return;
    closePanel();
  });
  window.addEventListener('matlock-live:content', discoverRoots);
  discoverRoots();
})();
