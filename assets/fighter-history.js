(() => {
  const MEMBERS = 'https://members.mmamatlock.com';
  const DATA_URL = MEMBERS + '/api/public/career-timelines';
  const validId = id => /^master-(?:FTR-\d+|JUDGEFTR-[a-f0-9]{20})$/.test(id);
  const report = (view,id) => MEMBERS + '/referee-report?view=' + view + '&id=' + encodeURIComponent(id)
    + (view === 'fighter' ? '#ob-fighter-timeline' : '');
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
        if (!alias) return;
        if (!index.has(alias)) index.set(alias,entry);
        else if (index.get(alias)?.id !== entry.id) index.set(alias,null);
      });
    });
    return index;
  }

  // Reuse the last verified response while an open article or Writer tab refreshes.
  function loadData() {
    if (!dataPromise || Date.now() - dataFetchedAt >= DATA_CACHE_MS) {
      dataFetchedAt = Date.now();
      dataPromise = fetch(DATA_URL, {credentials:'omit', headers:{Accept:'application/json'}})
        .then(response => {
          if (!response.ok) throw Error('Timeline unavailable');
          return response.json();
        }).then(({fighters}) => {
          if (!fighters || !Object.values(fighters).some(entry=>validId(entry?.id))) throw Error('Empty feed');
          latestFighters = Object.fromEntries(Object.entries(fighters).filter(([,entry])=>
            validId(entry?.id) && Array.isArray(entry.items) && entry.items.length));
          return latestFighters;
        }).catch(() => latestFighters);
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
          '<strong><a data-fighter-history-name></a></strong>',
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
            '<span class="fighter-history-source-copy"><span class="fighter-history-source-kicker">Referee Report</span><span class="fighter-history-source-title" data-fighter-history-source-title></span></span>',
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3h7v7M21 3l-10 10M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5"/></svg>',
          '</a>',
        '</section>',
      '</div>'
    ].join('');

    document.body.appendChild(panel);

    panel.addEventListener('mouseenter', cancelClose);
    panel.addEventListener('mouseleave', scheduleClose);
    panel.addEventListener('focusout',e=>{if(!panel.contains(e.relatedTarget))scheduleClose();});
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

  function orderedItems(entry) {
    // The shared reader already orders approximate dates and completed bookings.
    return entry.items || [];
  }

  function renderPanel(entry) {
    const shell = ensurePanel();
    const sortedEntry = { ...entry, items: orderedItems(entry) };
    currentEntry = sortedEntry;

    shell.querySelector('[data-fighter-history-name]').href = report('fighter', entry.id);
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

    selectItem(Math.max(0, sortedEntry.items.length - 1));
    list.scrollTop = list.scrollHeight;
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
    const linked = /^master-BOUT-\d+$/.test(item.boutId);
    source.href = linked ? report('bout', item.boutId) : report('fighter', currentEntry.id);
    const text = linked ? 'View fight' : 'Full career timeline';
    source.querySelector('[data-fighter-history-source-title]').textContent = text;
    source.setAttribute('aria-label',text + ' (opens in a new tab)');
    source.hidden = false;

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
    if(activeTrigger && activeTrigger!==trigger)activeTrigger.setAttribute('aria-expanded','false');
    activeTrigger = trigger;
    // Buttons created before a timeline update should show the newest loaded
    // entry, not the older object originally captured by their event handlers.
    const current = Object.values(latestFighters).find(f=>f.id===entry.id) || entry;
    renderPanel(current);

    const previewFrame = trigger.closest('[data-preview-frame]');
    panel.classList.toggle('is-preview-dark', previewFrame?.dataset.previewTheme === 'dark');
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    const timelineList = panel.querySelector('[data-fighter-history-list]');
    timelineList.scrollTop = timelineList.scrollHeight;
    requestAnimationFrame(() => positionPanel(trigger));

    // Refresh when the cache is due. Replace the panel only if the source data
    // changed, so an ordinary mouse-over doesn't reset the selected milestone.
    loadData().then(fighters => {
      if (activeTrigger !== trigger || panel?.hidden) return;
      const fresh = Object.values(fighters).find(f=>f.id===entry.id);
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

  function makeTrigger(node, entry) {
    const link = node.matches('a') ? node : document.createElement('a');
    if (node !== link) {
      link.textContent = node.textContent;
      node.replaceWith(link);
    }
    link.href = report('fighter',entry.id);
    link.classList.add('fighter-history-trigger');
    enhanced.add(link);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'fighter-history-open';
    button.setAttribute('aria-haspopup','dialog');
    button.setAttribute('aria-expanded','false');
    button.setAttribute('aria-label',entry.name+' career timeline');
    button.innerHTML = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 2v12M6 3h8M6 8h6M6 13h8"/><circle cx="3" cy="8" r="1.5" fill="currentColor"/></svg>';
    link.after(button);
    const hover = () => {
      if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) openPanel(button,entry);
    };
    link.addEventListener('mouseenter',hover);
    link.addEventListener('mouseleave',scheduleClose);
    button.addEventListener('mouseenter',cancelClose);
    button.addEventListener('mouseleave',scheduleClose);
    button.addEventListener('click',event=>{
      event.preventDefault();
      event.stopPropagation();
      openPanel(button,entry);
      panel.querySelector('[data-fighter-history-close]').focus({preventScroll:true});
    });
  }

  async function enhance(root) {
    if (!root?.isConnected) return;
    const fighters = await loadData();
    if (!root?.isConnected) return;
    const byId = new Map(Object.values(fighters).map(f => [f.id,f]));
    const index = buildFighterIndex(fighters);
    root.querySelectorAll('p strong, a[href*="referee-report"]').forEach(node=>{
      if (enhanced.has(node) || node.closest('.fighter-history-trigger,button,[contenteditable=true]')) return;
      if (!node.matches('a') && (node.closest('a') || node.querySelector('a'))) return;
      let entry;
      if (node.matches('a')) {
        let url;
        try {url = new URL(node.href);}catch{return;}
        if (url.origin!==MEMBERS || url.pathname!=='/referee-report' || url.searchParams.get('view')!=='fighter') return;
        entry=byId.get(url.searchParams.get('id'));
      } else {
        entry=index.get(fighterKey(node.textContent));
      }
      if (entry) makeTrigger(node,entry);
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
    if (event.key === 'Escape' && activeTrigger) { activeTrigger.focus({preventScroll:true}); closePanel(); }
  });
  document.addEventListener('click', event => {
    if (panel?.hidden) return;
    if (panel?.contains(event.target) || event.target.closest?.('.fighter-history-trigger')) return;
    closePanel();
  });
  window.addEventListener('matlock-live:content', discoverRoots);
  discoverRoots();
})();
