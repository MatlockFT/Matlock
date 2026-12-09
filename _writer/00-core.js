/* Generated public bundle source. Edit _writer/*.js, then run npm run build:frontend. */
(() => {
  const app = document.querySelector('[data-writer-app]');
  if (!app) return;

  const repo = app.dataset.repo || 'MatlockFT/Matlock';
  const mediaRepo = app.dataset.mediaRepo || repo;
  const authBase = String(app.dataset.authBase || '').replace(/\/$/, '');
  const fields = Object.fromEntries([...app.querySelectorAll('[data-field]')].map(el => [el.dataset.field, el]));
  const bodyEditor = fields.body;
  const libraryView = app.querySelector('[data-library-view]');
  const editorView = app.querySelector('[data-editor-view]');
  const workspace = app.querySelector('[data-workspace]');
  const previewFrame = app.querySelector('[data-preview-frame]');
  const previewThemeToggle = app.querySelector('[data-preview-theme-toggle]');
  const previewContent = app.querySelector('[data-preview-content]');
  const saveDraftButton = app.querySelector('[data-save-draft]');
  const publishButton = app.querySelector('[data-publish]');
  const scheduleButton = app.querySelector('[data-schedule]');
  const uploadButton = app.querySelector('[data-upload-image]');
  const imageFileInput = app.querySelector('[data-image-file]');
  const connectDialog = app.querySelector('[data-connect-dialog]');
  const tokenInput = app.querySelector('[data-github-token]');
  const toast = app.querySelector('[data-toast]');
  const libraryList = app.querySelector('[data-library-list]');
  const librarySearch = app.querySelector('[data-library-search]');
  const libraryStats = app.querySelector('[data-library-stats]');
  const historyDialog = app.querySelector('[data-history-dialog]');
  const historyList = app.querySelector('[data-history-list]');
  const conflictDialog = app.querySelector('[data-conflict-dialog]');
  const metaDetails = app.querySelector('.writer-meta');
  const htmlBlockRail = app.querySelector('[data-html-block-rail]');
  const htmlBlockPanelToggle = app.querySelector('[data-html-block-panel-toggle]');
  const htmlBlockCount = app.querySelector('[data-html-block-count]');
  const splitter = app.querySelector('[data-writer-splitter]');
  const publishCheckDialog = app.querySelector('[data-publish-check-dialog]');
  const publishCheckSummary = app.querySelector('[data-publish-check-summary]');
  const publishCheckList = app.querySelector('[data-publish-check-list]');
  const publishCheckProceed = app.querySelector('[data-publish-check-proceed]');

  let githubCredential = '';
  let githubLogin = '';
  let currentPath = '';
  let currentSha = '';
  let originalFrontmatter = '';
  let currentPublished = false;
  let selectedImageFile = null;
  let localImageUrl = '';
  let filenameTouched = false;
  let toastTimer = 0;
  let autosaveTimer = 0;
  let dirty = false;
  let libraryEntries = [];
  let libraryFilter = 'all';
  let pendingConflictMode = '';
  let pendingRemoteSha = '';
  let linkMode = 'link';
  let saveInFlight = false;
  let imageUploadInFlight = false;
  let videoUploadInFlight = false;
  let featuredImageRetryTimer = 0;
  let featuredImageRetryCount = 0;
  let featuredImageRetrySource = '';
  const inlineImageRetryTimers = new WeakMap();
  let previewTimer = 0;
  let librarySearchTimer = 0;
  let htmlBlocks = new Map();
  let editingHtmlBlockId = '';
  let htmlBlockPanelOpen = false;
  let splitRatio = 50;

  const controlledKeys = [
    'layout','title','description','date','created_at','published_at','last_modified_at','permalink','category','author','image','tags',
    'show_toc','pinned','members_only','members_slug','listing_visibility','spoiler_warning','preserve_line_breaks','news_feature','news_feature_until','publish_at','published'
  ];

  const templateBodies = {
    breakdown: {
      category: 'Breakdown',
      body: `## Fighter A vs. Fighter B\n\n|  | FIGHTER A | FIGHTER B |\n| --- | ---: | ---: |\n| Record |  |  |\n| Age |  |  |\n| Height |  |  |\n| Reach |  |  |\n| Weight |  |  |\n| Stance |  |  |\n\nStart with the style matchup and the question the fight is really asking.\n\nThen work through the specific technical edges, where each fighter is vulnerable, and what could change the fight.\n\n**Pick: Fighter A by KO/TKO, Round 1**\n`
    },
    card: {
      category: 'Breakdown',
      body: `Opening thoughts on the event and what matters most on the card.\n\n**Fight Predictions**\n\n- [Fighter A vs. Fighter B](#fighter-a-vs-fighter-b)\n- [Fighter C vs. Fighter D](#fighter-c-vs-fighter-d)\n\n---\n\n## Fighter A vs. Fighter B\n\nBreak down the matchup here.\n\n**Pick: Fighter A by Decision**\n\n---\n\n## Fighter C vs. Fighter D\n\nBreak down the matchup here.\n\n**Pick: Fighter C by KO/TKO, Round 2**\n`
    },
    news: {
      category: 'News',
      body: `Lead with the actual news in plain English.\n\nAdd the most important context: who said it, when it happened, and why it matters.\n\n([Source](https://example.com))\n\nClose with what is known, what is not known, and what happens next.\n`
    },
    opinion: {
      category: 'Opinion',
      body: `State the point clearly up front.\n\nExplain why you see it that way, using the strongest concrete examples first.\n\nAddress the most reasonable counterpoint without turning the article into a debate transcript.\n\nFinish with the consequence or larger point rather than repeating the opening sentence.\n`
    }
  };

  const today = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  function hideToast() {
    if (typeof toast.hidePopover === 'function' && toast.matches(':popover-open')) {
      try { toast.hidePopover(); } catch {}
    }
    toast.hidden = true;
  }

  function showToast(message, ms = 3200) {
    window.clearTimeout(toastTimer);
    toast.textContent = message;

    if (typeof toast.showPopover === 'function') {
      if (toast.matches(':popover-open')) {
        try { toast.hidePopover(); } catch {}
      }
      toast.hidden = false;
      try { toast.showPopover(); }
      catch { toast.hidden = false; }
    } else {
      toast.hidden = false;
    }

    toastTimer = window.setTimeout(hideToast, ms);
  }

  function saveStateKind(message) {
    const value = String(message || '').toLowerCase();
    if (/failed|expired|error/.test(value)) return 'error';
    if (/unsaved/.test(value)) return 'dirty';
    if (/saving|publishing|scheduling|loading|restoring/.test(value)) return 'working';
    if (/saved|published|scheduled/.test(value)) return 'saved';
    return 'neutral';
  }

  function setSaveState(message) {
    const el = app.querySelector('[data-save-state]');
    el.textContent = message;
    el.dataset.state = saveStateKind(message);
  }

  function setDocumentStatus(message) {
    const el = app.querySelector('[data-document-status]');
    el.textContent = message;
    el.dataset.state = String(message || 'document').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'document';
  }

  function setLocalStatus(message, state = 'saved') {
    const el = app.querySelector('[data-local-status]');
    if (!el) return;
    const text = el.querySelector('span') || el;
    text.textContent = message;
    el.dataset.state = state;
  }

  function readPreviewTheme() {
    try {
      return localStorage.getItem('matlock-v3-theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  }

  function setPreviewTheme(theme, { persist = false } = {}) {
    const next = theme === 'dark' ? 'dark' : 'light';
    previewFrame.dataset.previewTheme = next;

    if (previewThemeToggle) {
      const dark = next === 'dark';
      previewThemeToggle.textContent = dark ? 'Preview: Dark' : 'Preview: Light';
      previewThemeToggle.setAttribute('aria-pressed', String(dark));
      previewThemeToggle.setAttribute('aria-label', dark ? 'Use light preview' : 'Use dark preview');
      previewThemeToggle.title = dark ? 'Switch preview to light mode' : 'Switch preview to dark mode';
    }

    if (persist) {
      try { localStorage.setItem('matlock-v3-theme', next); } catch {}
    }
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function scalar(value) {
    if (value === undefined || value === null) return '';
    let v = String(value).trim();
    if (!v) return '';
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1).replace(/\\"/g, '"').replace(/''/g, "'");
    }
    if (v === 'true') return true;
    if (v === 'false') return false;
    return v;
  }

  function parseFrontmatter(text) {
    const normalized = String(text || '').replace(/\r\n?/g, '\n');
    const match = normalized.match(/^---\n([\s\S]*?)\n---\n?/);
    if (!match) return { meta: {}, body: normalized, frontmatter: '' };
    const frontmatter = match[1];
    const meta = {};
    const lines = frontmatter.split('\n');
    let key = '';

    for (const line of lines) {
      const top = line.match(/^([A-Za-z0-9_-]+):(?:\s*(.*))?$/);
      if (top) {
        key = top[1];
        meta[key] = top[2] ? scalar(top[2]) : '';
        continue;
      }
      if (!key) continue;
      const nested = line.match(/^\s{2}([A-Za-z0-9_-]+):(?:\s*(.*))?$/);
      if (nested) {
        if (!meta[key] || typeof meta[key] !== 'object' || Array.isArray(meta[key])) meta[key] = {};
        meta[key][nested[1]] = scalar(nested[2] || '');
        continue;
      }
      const item = line.match(/^\s*-\s*(.*)$/);
      if (item) {
        if (!Array.isArray(meta[key])) meta[key] = [];
        meta[key].push(scalar(item[1]));
        continue;
      }
      if (/^\s{2,}\S/.test(line) && typeof meta[key] === 'string') {
        meta[key] = `${meta[key]} ${line.trim()}`.trim();
      }
    }
    return { meta, body: normalized.slice(match[0].length), frontmatter };
  }

  function yamlQuote(value) {
    const s = String(value ?? '');
    if (!s) return '""';
    if (/[:#\[\]{}&,*!|>'"%@`\n\r]|^[-?:]\s|\s$|^\s/.test(s) || /^(true|false|null|~|\d+(?:\.\d+)?)$/i.test(s)) {
      return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    }
    return s;
  }

  function blockMap(frontmatter) {
    const lines = (frontmatter || '').split('\n');
    const blocks = [];
    let current = null;
    for (const line of lines) {
      const m = line.match(/^([A-Za-z0-9_-]+):/);
      if (m) {
        if (current) blocks.push(current);
        current = { key: m[1], lines: [line] };
      } else if (current) {
        current.lines.push(line);
      }
    }
    if (current) blocks.push(current);
    return blocks;
  }

  function localInputToIso(value) {
    if (!value) return '';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '' : d.toISOString();
  }

  function isoToLocalInput(value) {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    const offset = d.getTimezoneOffset();
    return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 16);
  }

  function buildControlledBlocks(publishedValue, { clearSchedule = false, firstPublishAt = '', modifiedAt = '' } = {}) {
    const originalMeta = parseFrontmatter(`---\n${originalFrontmatter}\n---\n`).meta;
    const dates = publicationDates.resolve({ meta: originalMeta, filename: fields.filename.value.trim(), createdDate: fields.date.value || today(), wasPublished: currentPublished, firstPublishAt: publishedValue ? firstPublishAt : '', modifiedAt });
    const tags = fields.tags.value.split(',').map(v => v.trim()).filter(Boolean);
    const imagePath = fields.imagePath.value.trim();
    const imageAlt = fields.imageAlt.value.trim();
    const imagePosition = fields.imagePosition.value;
    const publishIso = clearSchedule ? '' : localInputToIso(fields.publishAt.value);
    const newsFeature = Boolean(fields.newsFeature?.checked);
    const newsFeatureUntilIso = newsFeature ? localInputToIso(fields.newsFeatureUntil?.value) : '';
    return {
      layout: ['layout: post'],
      title: [`title: ${yamlQuote(fields.title.value.trim())}`],
      description: [`description: ${yamlQuote(fields.description.value.trim())}`],
      date: [`date: ${yamlQuote(dates.date || today())}`],
      created_at: dates.created_at ? [`created_at: ${yamlQuote(dates.created_at)}`] : [],
      published_at: dates.published_at ? [`published_at: ${yamlQuote(dates.published_at)}`] : [],
      last_modified_at: dates.last_modified_at ? [`last_modified_at: ${yamlQuote(dates.last_modified_at)}`] : [],
      permalink: dates.permalink ? [`permalink: ${yamlQuote(dates.permalink)}`] : [],
      category: [`category: ${yamlQuote(fields.category.value.trim() || 'Breakdown')}`],
      author: ['author: Matlock'],
      image: imagePath ? ['image:', `  path: ${yamlQuote(imagePath)}`, `  alt: ${yamlQuote(imageAlt || fields.title.value.trim())}`, `  position: ${yamlQuote(imagePosition || 'center center')}`] : ['image: ""'],
      tags: tags.length ? ['tags:', ...tags.map(tag => `  - ${yamlQuote(tag)}`)] : ['tags: []'],
      show_toc: [`show_toc: ${fields.showToc.checked ? 'true' : 'false'}`],
      pinned: [`pinned: ${fields.pinned.checked ? 'true' : 'false'}`],
      members_only: [`members_only: ${fields.membersOnly?.checked ? 'true' : 'false'}`],
      members_slug: fields.membersOnly?.checked ? [`members_slug: ${yamlQuote(membersArticleSlug())}`] : [],
      listing_visibility: ['listing_visibility: normal'],
      spoiler_warning: [`spoiler_warning: ${fields.spoilerWarning.checked ? 'true' : 'false'}`],
      preserve_line_breaks: ['preserve_line_breaks: true'],
      news_feature: newsFeature ? ['news_feature: true'] : [],
      news_feature_until: newsFeature && newsFeatureUntilIso ? [`news_feature_until: ${yamlQuote(newsFeatureUntilIso)}`] : [],
      publish_at: publishIso && !publishedValue ? [`publish_at: ${yamlQuote(publishIso)}`] : [],
      published: [`published: ${publishedValue ? 'true' : 'false'}`]
    };
  }

  function buildFrontmatter(publishedValue = currentPublished, options = {}) {
    const replacements = buildControlledBlocks(publishedValue, options);
    const existing = blockMap(originalFrontmatter);
    const used = new Set();
    const output = [];

    for (const block of existing) {
      if (Object.prototype.hasOwnProperty.call(replacements, block.key)) {
        output.push(...replacements[block.key]);
        used.add(block.key);
      } else {
        output.push(...block.lines);
      }
    }
    for (const key of controlledKeys) {
      if (!used.has(key) && Object.prototype.hasOwnProperty.call(replacements, key)) output.push(...replacements[key]);
    }
    return output.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function normalizeMarkdownDividers(text) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    const output = [];
    let fence = '';

    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const trimmed = line.trim();
      const fenceMatch = trimmed.match(/^(`{3,}|~{3,})/);

      if (fenceMatch) {
        const marker = fenceMatch[1][0];
        if (!fence) fence = marker;
        else if (fence === marker) fence = '';
        output.push(line);
        continue;
      }

      if (!fence && trimmed === '---') {
        if (output.length && output[output.length - 1] !== '') output.push('');
        output.push('---');
        const next = lines[index + 1];
        if (next !== undefined && next.trim() !== '') output.push('');
        continue;
      }

      output.push(line);
    }

    return output.join('\n');
  }

  function membersArticleSlug() {
    const filename = String(fields.filename?.value || '').trim();
    return filename.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.md$/i, '');
  }

  // Never put subscribers-only article text into the publicly visible GitHub repository.
  // Only this metadata/teaser is saved as a public Jekyll post.
  function publicMarkdownForSave(publishedValue = currentPublished, options = {}) {
    if (!fields.membersOnly?.checked) return fullMarkdown(publishedValue, options);
    const frontmatter = buildFrontmatter(publishedValue, options);
    return `---\n${frontmatter}\n---\n\nThis article is available to MMA Matlock members. [Read it with a membership](https://members.mmamatlock.com/post/${membersArticleSlug()}).\n`;
  }

  function fullMarkdown(publishedValue = currentPublished, options = {}) {
    // The preview is the layout authority for Writer media. Flush any visual
    // resize/wrap changes into the Markdown source immediately before export/save
    // so the published article cannot fall back to an older media layout.
    flushPreviewMediaLayoutsToSource();
    const body = normalizeMarkdownDividers(bodyEditor.value).replace(/^\s+/, '');
    return `---\n${buildFrontmatter(publishedValue, options)}\n---\n\n${expandHtmlBlocks(body)}`;
  }

  function slugify(value) {
    return String(value || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'article';
  }

  function originalPublicationDate() {
    const meta = parseFrontmatter(`---\n${originalFrontmatter}\n---\n`).meta;
    return publicationDates.firstPublication(meta, currentPublished);
  }

  function suggestFilename() {
    if (currentPath || filenameTouched) return;
    const title = fields.title.value.trim();
    if (!title) return;
    fields.filename.value = `${fields.date.value || today()}-${slugify(title)}.md`;
  }

  function safeUrl(value) {
    const url = String(value || '').trim();
    if (/^(https?:\/\/|\/|#|mailto:)/i.test(url)) return url.replace(/"/g, '&quot;');
    return '#';
  }

  function htmlBlockId() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID().replace(/-/g, '').slice(0, 8);
    return Math.random().toString(36).slice(2, 10);
  }

  function cleanHtmlLabel(value) {
    return String(value || 'HTML visual').replace(/[\]\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'HTML visual';
  }

  function structuredHtmlLabel(code) {
    const source = String(code || '');
    const type = source.match(/data-writer-block=["']([^"']+)["']/i)?.[1] || '';
    // encodeURIComponent leaves apostrophes unescaped. Match the actual
    // enclosing attribute quote instead of stopping at either quote type.
    const encoded = source.match(/data-writer-config=(["'])([\s\S]*?)\1/i)?.[2] || '';
    if (!type || !encoded) return '';
    try {
      const config = JSON.parse(decodeURIComponent(encoded));
      if (type === 'tale') {
        const a = String(config?.a?.name || '').trim();
        const b = String(config?.b?.name || '').trim();
        if (a && b) return cleanHtmlLabel(a + ' vs. ' + b);
      }
      if (type === 'stats') {
        const a = String(config?.fighterA || '').trim();
        const b = String(config?.fighterB || '').trim();
        if (a && b) return cleanHtmlLabel(a + ' vs. ' + b + ' · Stats');
      }
      if (type === 'pick') {
        const fighter = String(config?.fighter || '').trim();
        if (fighter) return cleanHtmlLabel('Pick · ' + fighter);
      }
    } catch {}
    return '';
  }

  function legacyHtmlLabel(code) {
    const heading = String(code || '').match(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/i);
    if (heading) {
      const label = heading[1].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();
      if (label) return cleanHtmlLabel(label);
    }
    const sectionClass = String(code || '').match(/<section\b[^>]*class=["']([^"']+)["']/i);
    if (sectionClass) return cleanHtmlLabel(sectionClass[1].split(/\s+/).join(' '));
    return 'HTML visual';
  }

  function inferHtmlLabel(code) {
    return structuredHtmlLabel(code) || legacyHtmlLabel(code);
  }

  function normalizeHtmlVisual(code) {
    const source = String(code || '').trim();
    if (!source) return '';
    if (/^<section\b[\s\S]*<\/section>\s*$/i.test(source)) return source;
    return `<section class="article-html-visual">\n${source}\n</section>`;
  }

  function htmlBlockToken(block) {
    return `[HTML VISUAL · ${cleanHtmlLabel(block.label)} · #${block.id}]`;
  }

  function htmlTokenMatch(line) {
    return String(line || '').trim().match(/^\[HTML VISUAL · .*? · #([A-Za-z0-9_-]+)\]$/);
  }

  function expandHtmlBlocks(text, { preview = false } = {}) {
    return String(text || '').replace(/^\[HTML VISUAL · (.*?) · #([A-Za-z0-9_-]+)\](?=[ \t]*\r?$)/gm, (token, label, id) => {
      const code = htmlBlocks.get(id)?.code || '';
      if (code) {
        if (!preview) return code;
        return code.replace(/^<section\b/i, '<section data-writer-html-block-id="' + id + '"');
      }
      if (!preview) return token;
      return '<div class="writer-preview-visual-recovery" data-missing-html-block="' + escapeHtml(id) + '">' +
        '<strong>Visual recovery needed</strong><span>' + escapeHtml(cleanHtmlLabel(label)) + '</span>' +
        '<small>The article text is safe, but this local visual source is missing.</small></div>';
    });
  }

  function normalizeWriterHtmlBlockCode(code) {
    let source=String(code||'');
    // Upgrade saved comparison templates in Writer using their stored config.
    // Previously published articles are not rewritten merely by opening them.
    if (/class="(?:fight-compare-sleek|fight-stats-sleek)(?:\s|")/.test(source) ||
        (/class="codec-comparison codec-(?:tale|stats)"/.test(source) &&
         (/&amp;(?:amp;)*(?:#0*39|#x0*27|apos|#0*34|#x0*22|quot|#0*38|#x0*26|amp|nbsp|lt|gt);/i.test(source) ||
          /data-writer-config="[^"]*&[^"]*;/.test(source)))) {
      const meta = structuredMeta(source);
      try {
        if (meta?.type === 'tale' && meta.config?.a && meta.config?.b &&
          (Array.isArray(meta.config.rows) || typeof meta.config.rows === 'string')) return buildTaleVisual(meta.config);
        if (meta?.type === 'stats' && meta.config &&
          (Array.isArray(meta.config.rows) || typeof meta.config.rows === 'string')) return buildStatsVisual(meta.config);
      } catch {} // Keep original markup if a legacy config cannot be read.
    }
    if (/data-writer-block="pick"/.test(source)) {
      const match=source.match(/data-writer-config="([^"]+)"/);
      if (match) {
        try {
          return buildPickVisual(JSON.parse(decodeURIComponent(match[1])));
        } catch {}
      }
      source=source.replace(/>\s*(?:MATLOCK PICK|Matlock Pick)\s*</g, ">Matlock's Pick<");
    }
    return source;
  }

  function rawHtmlVisualSections(text) {
    return [...String(text || '').matchAll(/<section\b[\s\S]*?<\/section>/gi)].map(match => {
      const original = match[0].trim();
      const code = normalizeWriterHtmlBlockCode(original);
      return {
        code,
        label: inferHtmlLabel(code),
        legacyLabel: legacyHtmlLabel(original),
        type: code.match(/data-writer-block=["']([^"']+)["']/i)?.[1] || ''
      };
    });
  }

  function collapseRawHtmlSections(text) {
    return String(text || '').replace(/<section\b[\s\S]*?<\/section>/gi, code => {
      const id = htmlBlockId();
      const normalized=normalizeWriterHtmlBlockCode(code.trim());
      const block = { id, label: inferHtmlLabel(normalized), code: normalized };
      htmlBlocks.set(id, block);
      return htmlBlockToken(block);
    });
  }

  function htmlVisualTokenRefs(text) {
    return [...String(text || '').matchAll(/^\[HTML VISUAL · (.*?) · #([A-Za-z0-9_-]+)\](?=[ \t]*\r?$)/gm)].map(match => ({
      token: match[0],
      label: cleanHtmlLabel(match[1]),
      id: match[2],
      index: match.index
    }));
  }

  function repairSavedHtmlVisualState(savedState, remoteState = null) {
    const saved = { ...(savedState || {}) };
    const blocks = new Map();
    for (const item of Array.isArray(saved.htmlBlocks) ? saved.htmlBlocks : []) {
      if (!item?.id || !item?.code) continue;
      blocks.set(String(item.id), {
        id: String(item.id),
        label: cleanHtmlLabel(item.label || inferHtmlLabel(item.code)),
        code: normalizeWriterHtmlBlockCode(item.code)
      });
    }

    const refs = htmlVisualTokenRefs(saved.body || '');
    const remoteSections = rawHtmlVisualSections(remoteState?.body || '');
    const usedRemote = new Set();
    let recovered = 0;
    let unresolved = 0;

    const normalizedLabel = value => cleanHtmlLabel(value).toLowerCase();

    for (const ref of refs) {
      if (blocks.get(ref.id)?.code) continue;

      let matchIndex = remoteSections.findIndex((section, index) => {
        if (usedRemote.has(index)) return false;
        const wanted = normalizedLabel(ref.label);
        return wanted === normalizedLabel(section.label) || wanted === normalizedLabel(section.legacyLabel);
      });

      // Older Writer revisions gave generic raw HTML blocks labels such as
      // "article-html-visual". Preserve their original order when repairing.
      if (matchIndex < 0 && normalizedLabel(ref.label) === 'article-html-visual') {
        matchIndex = remoteSections.findIndex((section, index) => !usedRemote.has(index) && normalizedLabel(section.legacyLabel) === 'article-html-visual');
      }

      if (matchIndex >= 0) {
        const section = remoteSections[matchIndex];
        usedRemote.add(matchIndex);
        blocks.set(ref.id, { id: ref.id, label: section.label, code: section.code });
        recovered += 1;
      } else {
        unresolved += 1;
      }
    }

    saved.htmlBlocks = [...blocks.values()];
    return { state: saved, recovered, unresolved, tokenCount: refs.length };
  }

  function prepareEditorBody(body, savedBlocks = []) {
    htmlBlocks = new Map();
    for (const item of Array.isArray(savedBlocks) ? savedBlocks : []) {
      if (!item?.id || !item?.code) continue;
      htmlBlocks.set(String(item.id), { id: String(item.id), label: cleanHtmlLabel(item.label || inferHtmlLabel(item.code)), code: normalizeWriterHtmlBlockCode(item.code) });
    }
    // A valid recovery can contain both tokenized visuals and raw sections.
    // Always collapse remaining raw sections instead of assuming one format.
    return collapseRawHtmlSections(String(body || ''));
  }

  function htmlBlockAtCursor() {
    const value = bodyEditor.value;
    const cursor = bodyEditor.selectionStart;
    const start = value.lastIndexOf('\n', Math.max(0, cursor - 1)) + 1;
    const next = value.indexOf('\n', cursor);
    const end = next === -1 ? value.length : next;
    const line = value.slice(start, end);
    const match = htmlTokenMatch(line);
    if (!match) return null;
    const block = htmlBlocks.get(match[1]);
    return block ? { block, start, end } : null;
  }

  function replaceHtmlToken(id, replacement) {
    const escaped = String(id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`^\\[HTML VISUAL · .*? · #${escaped}\\](?=[ \\t]*\\r?$)`, 'm');
    const value = bodyEditor.value;
    const match = re.exec(value);
    if (!match) return;
    const start = match.index, end = start + match[0].length;
    const selectionStart = bodyEditor.selectionStart, selectionEnd = bodyEditor.selectionEnd;
    const direction = bodyEditor.selectionDirection;
    const scrollTop = bodyEditor.scrollTop, scrollLeft = bodyEditor.scrollLeft;
    // A metadata-only edit often leaves the token text identical. Assigning the
    // same textarea value does not clear its selection, so the next insertion
    // could replace the very graphic we just edited.
    if (match[0] !== replacement) bodyEditor.setRangeText(replacement, start, end, 'preserve');
    if (selectionStart <= end && selectionEnd >= start) {
      const after = start + replacement.length;
      const nextLine = bodyEditor.value.indexOf('\n', after);
      const cursor = nextLine === -1 ? after : nextLine + 1;
      bodyEditor.setSelectionRange(cursor, cursor);
    } else {
      const delta = replacement.length - match[0].length;
      const shift = position => position > end ? position + delta : position;
      bodyEditor.setSelectionRange(shift(selectionStart), shift(selectionEnd), direction);
    }
    bodyEditor.scrollTop = scrollTop;
    bodyEditor.scrollLeft = scrollLeft;
  }

  function openHtmlDialog(blockId = '') {
    if(crepeSession&&!prepareCrepeHtmlDialog(blockId))return;
    const dialog = app.querySelector('[data-html-dialog]');
    // Toolbar HTML means insert. Editing an existing block requires its ID.
    const current = blockId && htmlBlocks.has(blockId) ? { block: htmlBlocks.get(blockId) } : null;
    editingHtmlBlockId = current?.block?.id || '';
    dialog.querySelector('[data-html-dialog-title]').textContent = current ? 'Edit HTML visual' : 'Insert HTML visual';
    dialog.querySelector('[data-html-label]').value = current?.block?.label || '';
    dialog.querySelector('[data-html-code]').value = current?.block?.code || '';
    dialog.querySelector('[data-html-insert]').textContent = current ? 'Save changes' : 'Insert visual';
    dialog.querySelector('[data-html-delete]').hidden = !current;
    dialog.showModal();
    window.setTimeout(() => dialog.querySelector('[data-html-code]').focus(), 0);
  }

  // Article order is authoritative. Retain unreferenced blocks for local recovery.
  function referencedHtmlBlocks() {
    const ids = [...new Set(htmlVisualTokenRefs(bodyEditor.value).map(ref => ref.id))];
    return ids.map(id => htmlBlocks.get(id)).filter(Boolean);
  }

  function setHtmlBlockPanel(open, { focus = false } = {}) {
    const hasBlocks = referencedHtmlBlocks().length > 0;
    htmlBlockPanelOpen = Boolean(open && hasBlocks);
    if (htmlBlockRail) htmlBlockRail.hidden = !htmlBlockPanelOpen;
    if (htmlBlockPanelToggle) {
      htmlBlockPanelToggle.hidden = !hasBlocks;
      htmlBlockPanelToggle.setAttribute('aria-expanded', String(htmlBlockPanelOpen));
      htmlBlockPanelToggle.classList.toggle('is-active', htmlBlockPanelOpen);
    }
    if (focus && htmlBlockPanelOpen) {
      window.setTimeout(() => htmlBlockRail?.querySelector('[data-html-block-edit]')?.focus(), 0);
    }
  }

  function renderHtmlBlockRail() {
    if (!htmlBlockRail) return;
    const blocks = referencedHtmlBlocks();
    if (htmlBlockCount) htmlBlockCount.textContent = String(blocks.length);
    if (htmlBlockPanelToggle) htmlBlockPanelToggle.hidden = blocks.length === 0;

    if (!blocks.length) {
      htmlBlockRail.innerHTML = '';
      delete htmlBlockRail.dataset.visualOrder;
      setHtmlBlockPanel(false);
      return;
    }

    const signature = JSON.stringify(blocks.map(block => [block.id,block.label,structuredMeta(block.code)?.type || 'html']));
    if (htmlBlockRail.dataset.visualOrder === signature) {
      setHtmlBlockPanel(htmlBlockPanelOpen);
      return;
    }
    htmlBlockRail.dataset.visualOrder = signature;
    htmlBlockRail.innerHTML = `
      <div class="writer-html-block-rail-head">
        <div>
          <span>Article graphics</span>
          <small>${blocks.length} ${blocks.length === 1 ? 'block' : 'blocks'} · click one to edit</small>
        </div>
        <button type="button" class="writer-html-block-close" data-html-block-panel-close aria-label="Close embedded visuals">×</button>
      </div>
      <div class="writer-html-block-list">
        ${blocks.map((block, index) => `
          <div class="writer-html-block-card">
            <button type="button" class="writer-html-block-card-main" data-html-block-edit="${escapeHtml(block.id)}" title="Edit ${escapeHtml(block.label)}">
              <span class="writer-html-block-index">${index + 1}</span>
              <span class="writer-html-block-card-copy">
                <strong>${escapeHtml(block.label)}</strong>
                <small>${escapeHtml(({tale:'Tale of the Tape',stats:'Fight statistics',pick:'Pick'})[structuredMeta(block.code)?.type] || 'Custom visual')}</small>
              </span>
              <span class="writer-html-block-action">Edit</span>
            </button>
            <button type="button" class="writer-html-block-delete" data-html-block-delete="${escapeHtml(block.id)}" aria-label="Delete ${escapeHtml(block.label)}" title="Delete ${escapeHtml(block.label)}">Delete</button>
          </div>
        `).join('')}
      </div>`;

    setHtmlBlockPanel(htmlBlockPanelOpen);
  }

  function deleteHtmlBlockById(id, { confirmDelete = true } = {}) {
    const block = htmlBlocks.get(id);
    if (!block) return false;
    if (confirmDelete && !window.confirm('Delete "' + (block.label || 'this visual') + '"?')) return false;
    replaceHtmlToken(id, '');
    htmlBlocks.delete(id);
    renderHtmlBlockRail();
    scheduleAutosave();
    updatePreview();
    showToast('Visual removed.');
    return true;
  }

  function focusHtmlBlockToken(id) {
    const block = htmlBlocks.get(id);
    if (!block) return false;
    const token = htmlBlockToken(block);
    const index = bodyEditor.value.indexOf(token);
    if (index >= 0) {
      bodyEditor.focus({ preventScroll: true });
      bodyEditor.setSelectionRange(index, index + token.length);
    }
    return true;
  }

  function openHtmlBlockById(id) {
    if (!focusHtmlBlockToken(id)) return;
    if (openStructuredBlockById(id)) return;
    openHtmlDialog(id);
  }

  function setArticleDetailsOpen(open) {
    if (metaDetails) metaDetails.open = Boolean(open);
  }

  function applySplitRatio(value, { persist = false } = {}) {
    const next = Math.max(32, Math.min(68, Number(value) || 50));
    splitRatio = next;
    workspace.style.setProperty('--writer-split', `${next}%`);
    if (splitter) splitter.setAttribute('aria-valuenow', String(Math.round(next)));
    if (persist) {
      try { localStorage.setItem('matlock-writer:split-ratio', String(next)); } catch {}
    }
  }

  function restoreSplitRatio() {
    try { applySplitRatio(Number(localStorage.getItem('matlock-writer:split-ratio') || 50)); }
    catch { applySplitRatio(50); }
  }

  function inlineMarkdown(text) {
    let s = escapeHtml(text);
    const code = [];
    s = s.replace(/`([^`]+)`/g, (_, c) => { code.push(`<code>${c}</code>`); return `@@CODE${code.length - 1}@@`; });
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+["']([^"']*)["'])?\)/g, (_, alt, url, title) => `<img src="${safeUrl(url)}" alt="${alt}"${title ? ` title="${escapeHtml(title)}"` : ''} loading="lazy">`);
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+["']([^"']*)["'])?\)/g, (_, label, url, title) => `<a href="${safeUrl(url)}"${/^https?:\/\//i.test(url) ? ' target="_blank" rel="noopener noreferrer"' : ''}${title ? ` title="${escapeHtml(title)}"` : ''}>${label}</a>`);
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    code.forEach((value, i) => { s = s.replace(`@@CODE${i}@@`, value); });
    return s;
  }

  function isTableSeparator(line) {
    const cells = line.trim().replace(/^\||\|$/g, '').split('|').map(v => v.trim());
    return cells.length > 1 && cells.every(cell => /^:?-{3,}:?$/.test(cell));
  }

  function splitCells(line) {
    return line.trim().replace(/^\||\|$/g, '').split('|').map(v => v.trim());
  }

  function allowedYoutubeEmbed(html) {
    const srcMatch = html.match(/src=["']([^"']+)["']/i);
    if (!srcMatch) return '';
    try {
      const u = new URL(srcMatch[1], location.origin);
      const okHost = ['youtube.com','www.youtube.com','youtube-nocookie.com','www.youtube-nocookie.com'].includes(u.hostname);
      if (!okHost || !/^\/embed\//.test(u.pathname)) return '';
      const src = escapeHtml(u.href);
      return `<div class="writer-embed" data-writer-embed="youtube" data-writer-embed-src="${src}"><iframe src="${src}" title="YouTube video" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen loading="lazy"></iframe></div>`;
    } catch { return ''; }
  }

