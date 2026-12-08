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
      return localStorage.getItem('matlock-v3-theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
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
    const escaped = String(id).replace(/[.*+?^${}()|[\]\\]/g, '\\/* Generated public bundle source. Edit _writer/*.js, then run npm run build:frontend. */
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
      return localStorage.getItem('matlock-v3-theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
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

');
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

/* Shared publication dates for Writer and scheduled posts. */
const publicationDates = (function makePublicationDates(){
  const valid=value=>{const s=typeof value==='string'?value.trim():'';return /^\d{4}-\d{2}-\d{2}(?:$|[T ])/i.test(s)&&Number.isFinite(Date.parse(s))?s:''};
  const fileParts=filename=>String(filename||'').split('/').pop().match(/^(\d{4}-\d{2}-\d{2})-(.+)\.md$/i);
  const fileDate=filename=>fileParts(filename)?.[1]||'';
  const firstPublication=(meta,wasPublished)=>valid(meta.published_at)||(wasPublished?valid(meta.date):'');
  const draftCreated=(meta,filename,fallback)=>valid(meta.created_at)||fileDate(filename)||valid(meta.date)||valid(fallback);
  function defaultUrl(filename,date,slug){
    const m=fileParts(filename),day=valid(date).slice(0,10)||m?.[1],title=String(slug||m?.[2]||'').trim();
    return day&&title?'/'+day.replace(/-/g,'/')+'/'+title+'.html':'';
  }
  function publicUrl(meta,filename){
    const explicit=typeof meta.permalink==='string'?meta.permalink.trim():'';
    if(explicit&&!/^\/\//.test(explicit)&&! /^[a-z]+:/i.test(explicit)){
      const m=fileParts(filename),day=(valid(meta.date)||fileDate(filename)).slice(0,10);
      const [year,month,d]=day.split('-'),title=String(meta.slug||m?.[2]||'');
      const replacements={year,month,day:d,title,slug:title};
      const resolved=explicit.replace(/:([a-z_]+)/g,(whole,key)=>Object.prototype.hasOwnProperty.call(replacements,key)?replacements[key]||whole:whole);
      return resolved.startsWith('/')?resolved:'/'+resolved;
    }
    return defaultUrl(filename,meta.date,meta.slug);
  }
  function resolve({meta={},filename,createdDate,wasPublished=false,firstPublishAt='',modifiedAt=''}){
    const prior=firstPublication(meta,wasPublished);
    const created=valid(meta.created_at)||valid(createdDate)||draftCreated(meta,filename,'');
    const published=prior||valid(firstPublishAt);
    // Lock a draft's default URL to its filename; preserve the date-derived URL
    // of already-live legacy posts without inventing a new publication date.
    const permalink=typeof meta.permalink==='string'&&meta.permalink.trim()?meta.permalink:(!prior?defaultUrl(filename,fileDate(filename),meta.slug):'');
    return {date:published||created,created_at:created,published_at:published,last_modified_at:valid(modifiedAt)||valid(meta.last_modified_at),permalink};
  }
  function scalar(yaml,key){const line=String(yaml).match(new RegExp('^'+key+':[ \\t]*(.*)$','m'));return line?line[1].trim().replace(/^(['"])(.*)\1$/,'$2'):''}
  function setScalar(yaml,key,value){
    const pattern=new RegExp('^'+key+':[ \\t]*[^\\n]*(?:\\n|$)','m'),line=key+': '+JSON.stringify(value);
    return pattern.test(yaml)?yaml.replace(pattern,match=>line+(match.endsWith('\n')?'\n':'')):yaml.trimEnd()+'\n'+line;
  }
  function publishDuePost(markdown,filename,now){
    const match=String(markdown).match(/^---\r?\n([\s\S]*?)\r?\n---(?=\r?\n|$)/);
    if(!match)return null;
    let yaml=match[1].replace(/\r\n/g,'\n');
    const scheduled=scalar(yaml,'publish_at');
    if(scalar(yaml,'published')!=='false'||!scheduled)return null;
    const due=Date.parse(scheduled);
    if(!Number.isFinite(due))throw Error(filename+': invalid publish_at value '+scheduled);
    if(due>now)return null;
    const meta=Object.fromEntries(['date','created_at','published_at','last_modified_at','permalink','slug'].map(key=>[key,scalar(yaml,key)]));
    const stamp=new Date(now).toISOString();
    const values=resolve({meta,filename,createdDate:draftCreated(meta,filename,''),firstPublishAt:stamp,modifiedAt:stamp});
    for(const [key,value] of Object.entries(values))if(value)yaml=setScalar(yaml,key,value);
    yaml=yaml.replace(/^published:[ \t]*false[ \t]*$/m,'published: true').replace(/^publish_at:[ \t]*[^\n]*(?:\n|$)/m,'').trimEnd();
    const newline=match[0].includes('\r\n')?'\r\n':'\n';
    return '---'+newline+yaml.replace(/\n/g,newline)+newline+'---'+markdown.slice(match[0].length);
  }
  return {valid,fileDate,firstPublication,draftCreated,publicUrl,resolve,scalar,setScalar,publishDuePost};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = publicationDates;
/* Shared record rules for Writer and the fighter-directory build. */
const writerFighterRecords = (function createFighterRecords(){
  const clean=value=>String(value??'').trim();
  function competition(fight){
    const event=clean(fight?.event||fight?.eventName||fight?.promotion);
    if(/\b(?:DWCS|DWTNCS|Contender Series|Dana White['’]s Contender|Road to UFC)\b/i.test(event)&&!/^UFC (?:\d+|Fight Night|on (?:ESPN|ABC|Fox))\b/i.test(event))return 'other';
    if(/\b(?:The Ultimate Fighter|TUF)\b/i.test(event)){
      if(/\b(?:Finale|Final)\b/i.test(event))return 'ufc';
      if(!/^UFC (?:\d+|Fight Night|on (?:ESPN|ABC|Fox))\b/i.test(event))return 'exhibition';
    }
    if(fight?.competitionClass)return clean(fight.competitionClass).toLowerCase();
    return /^(?:UFC\b|Noche UFC\b)/i.test(event)?'ufc':event?'other':'unknown';
  }
  function outcome(fight){
    const r=clean(fight?.result).toUpperCase().replace(/[\s\/.-]+/g,'');
    if(/^(?:NC|NOCONTEST)$/.test(r)||/\bno contest\b/i.test(clean(fight?.method)))return 'NC';
    return ({W:'W',WIN:'W',L:'L',LOSS:'L',D:'D',DRAW:'D'})[r]||'';
  }
  function parse(value){
    const m=clean(value).match(/^(\d+)\s*[-–]\s*(\d+)(?:\s*[-–]\s*(\d+))?(?:\s*\(\s*(\d+)\s*NC\s*\))?$/i);
    return m?[+m[1],+m[2],+(m[3]||0),+(m[4]||0)]:null;
  }
  const format=a=>a.slice(0,3).join('-')+(a[3]?' ('+a[3]+' NC)':'');
  function record(history,classes=null){
    const counts=[0,0,0,0],seen=new Set();
    let known=0;
    for(const fight of history||[]){
      if(classes&&!classes.has(competition(fight)))continue;
      const r=outcome(fight),i=['W','L','D','NC'].indexOf(r);if(i<0)continue;
      const id=clean(fight.fightId)||clean(fight.sourceUrl).match(/\/fight-details\/([a-f0-9]{16})(?:[/?#]|$)/i)?.[1];
      if(id&&seen.has(id))continue;
      if(id)seen.add(id);
      counts[i]++;known++;
    }
    return known?format(counts):'';
  }
  function subtract(overall,inside){
    const a=parse(overall),b=parse(inside);if(!a||!b)return '';
    const delta=a.map((v,i)=>v-b[i]);
    return delta.some(x=>x<0)?'':format(delta);
  }
  return {competition,outcome,parse,format,record,subtract};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = writerFighterRecords;
  function renderMarkdown(markdown) {
    let source = normalizeMarkdownDividers(markdown);
    source = source.replace(/<!--\s*WRITER_(?:IMAGE|VIDEO)_UPLOAD_[\w:-]+\s*-->/g, '');
    const rawHtmlBlocks = [];
    source = source.replace(/<section\b[\s\S]*?<\/section>/gi, html => {
      const safe = html.replace(/<script[\s\S]*?<\/script>/gi, '');
      rawHtmlBlocks.push(safe);
      return `\n@@RAWHTML${rawHtmlBlocks.length - 1}@@\n`;
    });
    source = source.replace(/<figure\b[^>]*class=["'][^"']*\barticle-inline-(?:image|video)\b[^"']*["'][^>]*>[\s\S]*?<\/figure>/gi, html => {
      const safe = html
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
        .replace(/\s(?:href|src)\s*=\s*(["'])javascript:[\s\S]*?\1/gi, '');
      rawHtmlBlocks.push(safe);
      return `\n@@RAWHTML${rawHtmlBlocks.length - 1}@@\n`;
    });
    const embeds = [];
    source = source.replace(/<div[^>]*>\s*(<iframe[\s\S]*?<\/iframe>)\s*<\/div>/gi, '$1');
    source = source.replace(/<iframe[\s\S]*?<\/iframe>/gi, html => {
      const allowed = allowedYoutubeEmbed(html);
      if (!allowed) return '';
      embeds.push(allowed);
      return `\n@@EMBED${embeds.length - 1}@@\n`;
    });
    source = source.replace(/<script[\s\S]*?<\/script>/gi, '');

    const lines = source.split('\n');
    const out = [];
    let tableRenderIndex = 0;
    let i = 0;
    const special = line => /^\s*(#{1,6}\s|```|>|[-*+]\s+|\d+\.\s+|(?:---+|___+|\*\*\*+)\s*$|@@(?:EMBED|RAWHTML)\d+@@\s*$)/.test(line);

    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i += 1; continue; }
      const rawHtml = line.trim().match(/^@@RAWHTML(\d+)@@$/);
      if (rawHtml) { out.push(rawHtmlBlocks[Number(rawHtml[1])] || ''); i += 1; continue; }
      const embed = line.trim().match(/^@@EMBED(\d+)@@$/);
      if (embed) { out.push(embeds[Number(embed[1])] || ''); i += 1; continue; }
      const fence = line.match(/^\s*```([^\s]*)\s*$/);
      if (fence) {
        const code = [];
        i += 1;
        while (i < lines.length && !/^\s*```/.test(lines[i])) { code.push(lines[i]); i += 1; }
        if (i < lines.length) i += 1;
        out.push(`<pre><code${fence[1] ? ` class="language-${escapeHtml(fence[1])}"` : ''}>${escapeHtml(code.join('\n'))}</code></pre>`);
        continue;
      }
      const heading = line.match(/^\s*(#{1,6})\s+(.+)$/);
      if (heading) {
        const level = heading[1].length;
        out.push(`<h${level}>${inlineMarkdown(heading[2].replace(/\s+#+\s*$/, ''))}</h${level}>`);
        i += 1;
        continue;
      }
      if (/^\s*(---+|___+|\*\*\*+)\s*$/.test(line)) { out.push('<hr>'); i += 1; continue; }
      if (i + 1 < lines.length && line.includes('|') && isTableSeparator(lines[i + 1])) {
        const headers = splitCells(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim() && lines[i].includes('|') && !special(lines[i])) {
          rows.push(splitCells(lines[i]));
          i += 1;
        }
        out.push(`<table data-writer-table-index="${tableRenderIndex++}"><thead><tr>${headers.map(c => `<th>${inlineMarkdown(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${headers.map((_, idx) => `<td>${inlineMarkdown(row[idx] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
        continue;
      }
      if (/^\s*>/.test(line)) {
        const parts = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) {
          parts.push(lines[i].replace(/^\s*>\s?/, ''));
          i += 1;
        }
        const paragraphs = [];
        let current = [];
        const flush = () => {
          if (!current.length) return;
          paragraphs.push(current.join('\n'));
          current = [];
        };
        parts.forEach(part => {
          if (!part.trim()) flush();
          else current.push(part.trim());
        });
        flush();
        out.push(`<blockquote>${(paragraphs.length ? paragraphs : ['']).map(part => `<p>${inlineMarkdown(part)}</p>`).join('')}</blockquote>`);
        continue;
      }
      if (/^\s*[-*+]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*[-*+]\s+/, '')); i += 1; }
        out.push(`<ul>${items.map(item => `<li>${inlineMarkdown(item)}</li>`).join('')}</ul>`);
        continue;
      }
      if (/^\s*\d+\.\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*\d+\.\s+/, '')); i += 1; }
        out.push(`<ol>${items.map(item => `<li>${inlineMarkdown(item)}</li>`).join('')}</ol>`);
        continue;
      }
      const para = [line.trim()];
      i += 1;
      while (i < lines.length && lines[i].trim() && !special(lines[i]) && !(i + 1 < lines.length && lines[i].includes('|') && isTableSeparator(lines[i + 1]))) {
        para.push(lines[i].trim());
        i += 1;
      }
      out.push(`<p>${inlineMarkdown(para.join('\n'))}</p>`);
    }
    return out.join('\n');
  }

  function formatDate(dateString) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString || '')) return '';
    const [y,m,d] = dateString.split('-').map(Number);
    return new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(y,m-1,d)));
  }

  function formatDateTime(value) {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}).format(d);
  }

  function writerPreviewAssetUrl(path, retry = 0) {
    const normalized = normalizeImagePath(path);
    if (/^\/assets\/uploads\//i.test(normalized)) {
      const base = `https://raw.githubusercontent.com/${repo}/main${normalized}`;
      return retry ? `${base}?writer_retry=${retry}-${Date.now()}` : base;
    }
    return normalized;
  }

  function clearFeaturedImageRetry() {
    window.clearTimeout(featuredImageRetryTimer);
    featuredImageRetryTimer = 0;
    featuredImageRetryCount = 0;
    featuredImageRetrySource = '';
  }

  function clearLocalFeaturedPreview() {
    if (localImageUrl) URL.revokeObjectURL(localImageUrl);
    localImageUrl = '';
    selectedImageFile = null;
    if (imageFileInput) imageFileInput.value = '';
    clearFeaturedImageRetry();
  }

  function loadFeaturedImagePreview(image, shell, imageError, source) {
    const canonical = normalizeImagePath(source);
    if (!canonical) return;

    if (featuredImageRetrySource !== canonical) {
      clearFeaturedImageRetry();
      featuredImageRetrySource = canonical;
    }

    shell.classList.remove('is-missing');
    shell.classList.add('is-loading');
    if (imageError) imageError.hidden = true;
    image.dataset.writerCanonicalSource = canonical;

    image.onload = () => {
      if (image.dataset.writerCanonicalSource !== canonical) return;
      window.clearTimeout(featuredImageRetryTimer);
      featuredImageRetryTimer = 0;
      featuredImageRetryCount = 0;
      shell.classList.remove('is-loading', 'is-missing');
      if (imageError) imageError.hidden = true;
    };

    image.onerror = () => {
      if (image.dataset.writerCanonicalSource !== canonical || localImageUrl) return;
      const delays = [900, 1600, 2800, 4500, 7000, 10000, 15000];
      if (featuredImageRetryCount < delays.length) {
        const attempt = featuredImageRetryCount + 1;
        const delay = delays[featuredImageRetryCount];
        featuredImageRetryCount = attempt;
        shell.classList.remove('is-missing');
        shell.classList.add('is-loading');
        if (imageError) imageError.hidden = true;
        window.clearTimeout(featuredImageRetryTimer);
        featuredImageRetryTimer = window.setTimeout(() => {
          if (image.dataset.writerCanonicalSource !== canonical || localImageUrl) return;
          image.src = writerPreviewAssetUrl(canonical, attempt);
        }, delay);
        return;
      }
      shell.classList.remove('is-loading');
      shell.classList.add('is-missing');
      if (imageError) imageError.hidden = false;
    };

    image.src = writerPreviewAssetUrl(canonical, featuredImageRetryCount);
  }

  function hydratePreviewImages() {
    if (!previewContent) return;
    previewContent.querySelectorAll('img').forEach(img => {
      const original = img.dataset.writerSource || img.getAttribute('src') || '';
      if (!img.dataset.writerSource && /^\/assets\/uploads\//i.test(original)) {
        img.dataset.writerSource = original;
      }
      const source = img.dataset.writerSource || original;
      if (!/^\/assets\/uploads\//i.test(source)) return;

      let attempt = Number(img.dataset.writerRetryAttempt || '0');
      const setSource = () => {
        img.setAttribute('src', writerPreviewAssetUrl(source, attempt));
      };

      img.onload = () => {
        img.dataset.writerRetryAttempt = '0';
        const timer = inlineImageRetryTimers.get(img);
        if (timer) window.clearTimeout(timer);
        inlineImageRetryTimers.delete(img);
      };

      img.onerror = () => {
        const delays = [900, 1600, 2800, 4500, 7000, 10000];
        if (attempt >= delays.length) return;
        const delay = delays[attempt];
        attempt += 1;
        img.dataset.writerRetryAttempt = String(attempt);
        const timer = window.setTimeout(() => {
          if (!img.isConnected) return;
          setSource();
        }, delay);
        inlineImageRetryTimers.set(img, timer);
      };

      const current = img.getAttribute('src') || '';
      const expected = writerPreviewAssetUrl(source, attempt);
      if (current !== expected && !/^https:\/\/raw\.githubusercontent\.com\//i.test(current)) {
        img.setAttribute('src', expected);
      }
    });
  }

  function normalizeImagePath(path) {
    const p = String(path || '').trim();
    if (!p) return '';
    if (/^(https?:\/\/|blob:|data:)/i.test(p)) return p;
    return p.startsWith('/') ? p : `/${p}`;
  }

  function countWords(text) {
    const clean = String(text || '').replace(/<[^>]+>/g,' ').replace(/[#*_>`|\[\]()!-]/g,' ');
    const words = clean.trim().match(/\b[\w’'-]+\b/g);
    return words ? words.length : 0;
  }

  function previewEmbedKey(node) {
    if (!node || node.nodeType !== Node.ELEMENT_NODE) return '';
    if (node.matches('.writer-preview-html-shell')) {
      const section = node.querySelector(':scope > section[data-writer-html-block-id]');
      const id = section?.dataset.writerHtmlBlockId || '';
      if (id) return `html:${id}`;
    }
    if (node.matches('section[data-writer-html-block-id]')) {
      const id = node.dataset.writerHtmlBlockId || '';
      if (id) return `html:${id}`;
    }
    if (node.matches('.writer-preview-table-shell')) {
      const table = node.querySelector(':scope > table[data-writer-table-index]');
      if (table) return `table:${table.dataset.writerTableIndex || ''}`;
    }
    if (node.matches('table[data-writer-table-index]')) {
      return `table:${node.dataset.writerTableIndex || ''}`;
    }
    if (node.matches('.writer-embed[data-writer-embed-src]')) {
      return `youtube:${node.getAttribute('data-writer-embed-src') || ''}`;
    }
    if (node.matches('.writer-x-embed[data-writer-x-url]')) {
      return `x:${node.getAttribute('data-writer-x-url') || ''}`;
    }
    if (node.matches('figure.article-inline-image, figure.article-inline-video')) {
      const mediaId = node.getAttribute('data-writer-media-id') || '';
      if (mediaId) return 'media:' + mediaId;
      if (node.matches('figure.article-inline-image')) {
        const img = node.querySelector('img');
        const source = img?.dataset.writerSource || img?.getAttribute('src') || '';
        if (source) return 'image:' + source;
      } else {
        const video = node.querySelector('video');
        const source = video?.getAttribute('src') || video?.querySelector('source')?.getAttribute('src') || video?.currentSrc || '';
        if (source) return 'video:' + source;
      }
    }
    if (node.matches('a') && node.textContent.trim().toUpperCase() === 'EMBED X') {
      const clean = xStatusUrl(node.href);
      if (clean) return `x:${clean}`;
    }
    if (node.matches('p')) {
      const links = node.querySelectorAll('a');
      if (links.length === 1 && node.textContent.trim().toUpperCase() === 'EMBED X') {
        const clean = xStatusUrl(links[0].href);
        if (clean) return `x:${clean}`;
      }
    }
    return '';
  }

  function syncPreviewMediaLayout(existing, next) {
    if (!existing?.matches?.('figure.article-inline-image, figure.article-inline-video')) return;
    if (!next?.matches?.('figure.article-inline-image, figure.article-inline-video')) return;

    [...existing.classList].forEach(name => {
      if (/^article-inline-(?:image|video)--(?:break|wrap|left|center|right|small|medium|large|full)$/.test(name)) existing.classList.remove(name);
    });
    [...next.classList].forEach(name => {
      if (/^article-inline-(?:image|video)--(?:break|wrap|left|center|right|small|medium|large|full)$/.test(name)) existing.classList.add(name);
    });
    ['writerMediaId','mediaFlow','mediaAlign','mediaWidth'].forEach(key => {
      if (next.dataset[key] !== undefined) existing.dataset[key] = next.dataset[key];
      else delete existing.dataset[key];
    });
    const width = next.style.getPropertyValue('--media-width');
    if (width) existing.style.setProperty('--media-width', width);
    else existing.style.removeProperty('--media-width');
  }

  function preservePreviewKeyedNode(existing, next, key) {
    if (!key) return false;
    if (key.startsWith('html:')) {
      const shell = existing.matches?.('.writer-preview-html-shell')
        ? existing
        : existing.closest?.('.writer-preview-html-shell');
      if (!shell) return false;
      const section = next.matches?.('section[data-writer-html-block-id]')
        ? next
        : next.querySelector?.('section[data-writer-html-block-id]');
      const id = section?.dataset.writerHtmlBlockId || '';
      const source = id ? (htmlBlocks.get(id)?.code || '') : '';
      return shell._writerHtmlSourceCode === source;
    }
    if (key.startsWith('table:')) {
      const existingTable = existing.matches?.('table[data-writer-table-index]')
        ? existing
        : existing.querySelector?.(':scope > table[data-writer-table-index]');
      const nextTable = next.matches?.('table[data-writer-table-index]')
        ? next
        : next.querySelector?.(':scope > table[data-writer-table-index]');
      if (!existingTable || !nextTable) return false;
      const markup = nextTable.outerHTML;
      if (writerPreviewMarkup.get(existingTable) !== markup) {
        syncPreviewChildren(existingTable, nextTable);
        writerPreviewMarkup.set(existingTable, markup);
      }
      return true;
    }
    syncPreviewMediaLayout(existing, next);
    return true;
  }

  // Preserve existing inline nodes when Markdown changes. Replacing innerHTML on
  // every keystroke reconstructs the whole paragraph's descendants and can make
  // the live preview visibly jump as the browser recalculates layout.
  function syncPreviewElement(existing, next) {
    if (!existing || !next || existing.tagName !== next.tagName) return false;
    if (previewEmbedKey(existing) || previewEmbedKey(next)) return false;

    const markup = next.outerHTML;
    for (const attribute of [...existing.attributes]) {
      if (!next.hasAttribute(attribute.name)) existing.removeAttribute(attribute.name);
    }
    for (const attribute of [...next.attributes]) {
      if (existing.getAttribute(attribute.name) !== attribute.value) {
        existing.setAttribute(attribute.name, attribute.value);
      }
    }

    syncPreviewChildren(existing, next);
    writerPreviewMarkup.set(existing, markup);
    return true;
  }

  function syncPreviewChildren(existing, next) {
    const previous = [...existing.childNodes];
    const incoming = [...next.childNodes];
    const identity = node => node.nodeType === Node.ELEMENT_NODE
      ? writerPreviewIdentity(node) : `${node.nodeType}:${node.nodeValue}`;
    const available = new Map();
    previous.forEach(node => {
      const key = identity(node);
      if (!available.has(key)) available.set(key, []);
      available.get(key).push(node);
    });
    const reserved = new Map(), retained = new Set();
    incoming.forEach(node => {
      const candidates = available.get(identity(node));
      while (candidates?.length) {
        const candidate = candidates.shift(), key = previewEmbedKey(node);
        if (key && !preservePreviewKeyedNode(candidate, node, key)) continue;
        reserved.set(node, candidate); retained.add(candidate); break;
      }
    });
    let cursor = existing.firstChild;
    for (const nextChild of incoming) {
      const saved = reserved.get(nextChild);
      if (saved) {
        // Deleting content before an iframe must not move the iframe itself.
        while (cursor && cursor !== saved && !retained.has(cursor)) {
          const removed = cursor; cursor = cursor.nextSibling; removed.remove();
        }
        if (saved !== cursor) existing.insertBefore(saved, cursor);
        cursor = saved.nextSibling;
        continue;
      }
      if (cursor && !retained.has(cursor) && cursor.nodeType === nextChild.nodeType) {
        if (cursor.nodeType === Node.TEXT_NODE || cursor.nodeType === Node.COMMENT_NODE) {
          if (cursor.nodeValue !== nextChild.nodeValue) cursor.nodeValue = nextChild.nodeValue;
          retained.add(cursor);
          cursor = cursor.nextSibling;
          continue;
        }

        if (cursor.nodeType === Node.ELEMENT_NODE &&
            cursor.tagName === nextChild.tagName &&
            !previewEmbedKey(cursor) &&
            !previewEmbedKey(nextChild)) {
          syncPreviewElement(cursor, nextChild);
          retained.add(cursor);
          cursor = cursor.nextSibling;
          continue;
        }
      }

      rememberPreviewMarkup(nextChild);
      existing.insertBefore(nextChild, cursor);
    }
    previous.forEach(node => { if (!retained.has(node)) node.remove(); });
  }

  // Exact content identity keeps untouched blocks (including scroll anchors) in
  // place if a paragraph, heading, or visual is inserted earlier in the story.
  // Index-based patching changes the meaning of existing nodes and can cause
  // the preview to bounce even without any explicit scrollTop assignments.
  const writerPreviewMarkup = new WeakMap();
  function rememberPreviewMarkup(node) {
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    writerPreviewMarkup.set(node, node.outerHTML);
    [...node.children].forEach(rememberPreviewMarkup);
  }
  function writerPreviewIdentity(node) {
    const key = previewEmbedKey(node);
    return key ? 'embed:' + key : 'markup:' + (writerPreviewMarkup.get(node) || node.outerHTML);
  }


  // Track canonical Markdown HTML before visuals are hydrated. Raw and live
  // element markup cannot be compared reliably after editor controls are added.
  let writerPreviewCanonicalSignatures = [];
  function writerPreviewSameTextStructure(a, b) {
    if (a.nodeType !== b.nodeType) return false;
    if (a.nodeType === Node.TEXT_NODE) return true;
    if (a.nodeType !== Node.ELEMENT_NODE || a.tagName !== b.tagName) return false;
    if (a.attributes.length !== b.attributes.length) return false;
    for (const attr of a.attributes) {
      if (b.getAttribute(attr.name) !== attr.value) return false;
    }
    if (a.childNodes.length !== b.childNodes.length) return false;
    for (let i = 0; i < a.childNodes.length; i++) {
      if (!writerPreviewSameTextStructure(a.childNodes[i], b.childNodes[i])) return false;
    }
    return true;
  }

  function patchPreviewContent(html) {
    const template = document.createElement('template');
    template.innerHTML = html || '<p class="writer-preview-empty">Start writing on the left. Your article will appear here immediately.</p>';
    const incoming = [...template.content.children];
    const previous = [...previewContent.children];
    // For keyed visuals, compare both ID and HTML. A Tale of the Tape
    // or table edit can change its contents while retaining the same key.
    const signatures = incoming.map(node => {
      const key = previewEmbedKey(node);
      const identity = writerPreviewIdentity(node);
      return key ? identity + ':' + node.outerHTML : identity;
    });
    const previousSignatures = writerPreviewCanonicalSignatures.length === previous.length
      ? writerPreviewCanonicalSignatures : previous.map(writerPreviewIdentity);
    // Real-time text updates change existing text nodes only; no article
    // reconstruction or expensive media hydration on every keystroke.
    if (previous.length && previous.length === incoming.length) {
      let changed = -1;
      for (let i = 0; i < incoming.length; i++) {
        if (previousSignatures[i] === signatures[i]) continue;
        if (changed !== -1) { changed = -2; break; }
        changed = i;
      }
      if (changed === -1) {
        writerPreviewCanonicalSignatures = signatures;
        return true;
      }
      if (changed >= 0) {
        const existing = previous[changed], next = incoming[changed];
        if (/^(P|H[1-6])$/.test(existing.tagName) &&
            !previewEmbedKey(existing) && !previewEmbedKey(next) &&
            writerPreviewSameTextStructure(existing, next)) {
          writerPreviewMarkup.set(existing, next.outerHTML);
          syncPreviewChildren(existing, next);
          writerPreviewCanonicalSignatures = signatures;
          return true;
        }
      }
    }

    // Reserve identical existing nodes before trying to patch edited nodes.
    // This prevents an insertion above the viewport from consuming the element
    // the browser is using as its scroll anchor.
    const availableByIdentity = new Map();
    previous.forEach((node, index) => {
      const identity = previewEmbedKey(node) ? writerPreviewIdentity(node) : previousSignatures[index];
      if (!availableByIdentity.has(identity)) availableByIdentity.set(identity, []);
      availableByIdentity.get(identity).push(node);
    });
    const reserved = new Map();
    const retained = new Set();
    incoming.forEach((next, index) => {
      const candidates = availableByIdentity.get(previewEmbedKey(next) ? writerPreviewIdentity(next) : signatures[index]);
      while (candidates?.length) {
        const existing = candidates.shift();
        const embedKey = previewEmbedKey(next);
        if (embedKey && !preservePreviewKeyedNode(existing, next, embedKey)) continue;
        reserved.set(next, existing);
        retained.add(existing);
        break;
      }
    });

    let cursor = previewContent.firstElementChild;
    incoming.forEach(next => {
      const existing = reserved.get(next);
      if (existing) {
        // insertBefore on an already connected iframe ancestor reloads it.
        // Remove obsolete preceding blocks instead of moving retained media.
        while (cursor && cursor !== existing && !retained.has(cursor)) {
          const removed = cursor; cursor = cursor.nextElementSibling; removed.remove();
        }
        if (existing !== cursor) previewContent.insertBefore(existing, cursor);
        cursor = existing.nextElementSibling;
        return;
      }

      // Edit a changed paragraph in place, without rebuilding its descendants.
      // Reserved later paragraphs must not be recycled as replacement content.
      if (cursor && !retained.has(cursor) &&
          !previewEmbedKey(cursor) && !previewEmbedKey(next) &&
          syncPreviewElement(cursor, next)) {
        retained.add(cursor);
        cursor = cursor.nextElementSibling;
        return;
      }

      rememberPreviewMarkup(next);
      previewContent.insertBefore(next, cursor);
    });

    previous.forEach(node => {
      if (!retained.has(node)) node.remove();
    });
    [...previewContent.childNodes].forEach(node => {
      if (node.nodeType === Node.TEXT_NODE && !node.textContent.trim()) node.remove();
    });
    writerPreviewCanonicalSignatures = signatures;
    return false;
  }

  function sourceMediaBlocks(text = bodyEditor.value) {
    return [...String(text || '').matchAll(/<figure\b[^>]*class=["'][^"']*\barticle-inline-(?:image|video)\b[^"']*["'][^>]*>[\s\S]*?<\/figure>/gi)];
  }

  function mediaSourceBlockForFigure(figure) {
    const blocks = sourceMediaBlocks();
    const mediaId = String(figure?.dataset.writerMediaId || '').trim();

    // Prefer the stable media id. Index matching is fragile when preview-only
    // nodes or recovered embeds change the DOM order.
    if (mediaId) {
      const byId = blocks.find(block => {
        const opening = block[0].match(/^<figure\b[^>]*>/i)?.[0] || '';
        const sourceId = opening.match(/\bdata-writer-media-id=["']([^"']+)["']/i)?.[1] || '';
        return sourceId === mediaId;
      });
      if (byId) return byId;
    }

    const previewFigures = [...previewContent.querySelectorAll('figure.article-inline-image, figure.article-inline-video')];
    const index = previewFigures.indexOf(figure);
    return index >= 0 ? (blocks[index] || null) : null;
  }

  function ensurePreviewMediaIdentity(figure) {
    if (!figure) return '';
    if (figure.dataset.writerMediaId) return figure.dataset.writerMediaId;

    const blockMatch = mediaSourceBlockForFigure(figure);
    if (!blockMatch) return '';

    const existing = blockMatch[0].match(/\bdata-writer-media-id=["']([^"']+)["']/i)?.[1] || '';
    const id = existing || mediaBlockId();
    figure.dataset.writerMediaId = id;
    if (existing) return id;

    const opening = blockMatch[0].match(/^<figure\b[^>]*>/i)?.[0] || '';
    if (!opening) return '';
    const replacementOpening = opening.replace(/^<figure\b/i, '<figure data-writer-media-id="' + id + '"');
    const replacementBlock = blockMatch[0].replace(opening, replacementOpening);
    bodyEditor.value = bodyEditor.value.slice(0, blockMatch.index) + replacementBlock + bodyEditor.value.slice(blockMatch.index + blockMatch[0].length);
    return id;
  }

  function readPreviewMediaLayout(figure) {
    const classList = figure?.classList;
    const flow = figure?.dataset.mediaFlow === 'wrap' || classList?.contains('article-inline-image--wrap') || classList?.contains('article-inline-video--wrap') ? 'wrap' : 'break';
    let align = figure?.dataset.mediaAlign || '';
    if (!['left','center','right'].includes(align)) {
      align = classList?.contains('article-inline-image--right') || classList?.contains('article-inline-video--right')
        ? 'right'
        : classList?.contains('article-inline-image--left') || classList?.contains('article-inline-video--left')
          ? 'left'
          : 'center';
    }
    let width = Number.parseFloat(figure?.dataset.mediaWidth || figure?.style.getPropertyValue('--media-width'));
    if (!Number.isFinite(width)) {
      if (classList?.contains('article-inline-image--small')) width = 35;
      else if (classList?.contains('article-inline-image--medium')) width = 50;
      else if (classList?.contains('article-inline-image--large')) width = 70;
      else width = flow === 'wrap' ? 50 : 100;
    }
    width = mediaWidthValue(width, flow);
    return { flow, align, width };
  }

  function applyPreviewMediaLayout(figure, layout) {
    if (!figure) return;
    const base = figure.matches('.article-inline-video') ? 'article-inline-video' : 'article-inline-image';
    const nextFlow = layout.flow === 'wrap' ? 'wrap' : 'break';
    let nextAlign = ['left','center','right'].includes(layout.align) ? layout.align : 'center';
    if (nextFlow === 'wrap' && nextAlign === 'center') nextAlign = 'left';
    const nextWidth = mediaWidthValue(layout.width, nextFlow);

    [...figure.classList].forEach(name => {
      if (new RegExp('^' + base + '--(?:break|wrap|left|center|right|small|medium|large|full)$').test(name)) figure.classList.remove(name);
    });
    figure.classList.add(base + '--' + nextFlow, base + '--' + nextAlign);
    figure.dataset.mediaFlow = nextFlow;
    figure.dataset.mediaAlign = nextAlign;
    figure.dataset.mediaWidth = String(Math.round(nextWidth * 10) / 10);
    figure.style.setProperty('--media-width', nextWidth + '%');
    syncPreviewMediaTools(figure);
  }

  function rewriteMediaOpeningTag(opening, figure) {
    const holder = document.createElement('div');
    holder.innerHTML = opening + '</figure>';
    const node = holder.querySelector('figure');
    if (!node) return opening;

    const layout = readPreviewMediaLayout(figure);
    const base = figure.matches('.article-inline-video') ? 'article-inline-video' : 'article-inline-image';
    [...node.classList].forEach(name => {
      if (new RegExp('^' + base + '--(?:break|wrap|left|center|right|small|medium|large|full)$').test(name)) node.classList.remove(name);
    });
    node.classList.add(base + '--' + layout.flow, base + '--' + layout.align);
    node.dataset.writerMediaId = figure.dataset.writerMediaId || node.dataset.writerMediaId || mediaBlockId();
    node.dataset.mediaFlow = layout.flow;
    node.dataset.mediaAlign = layout.align;
    node.dataset.mediaWidth = String(Math.round(layout.width * 10) / 10);
    node.style.setProperty('--media-width', layout.width + '%');

    return node.outerHTML.match(/^<figure\b[^>]*>/i)?.[0] || opening;
  }

  function persistPreviewMediaLayout(figure) {
    if(crepeSession)return false;
    if (!ensurePreviewMediaIdentity(figure)) {
      showToast('Could not match that media block back to the article source.', 5000);
      return false;
    }

    const blockMatch = mediaSourceBlockForFigure(figure);
    if (!blockMatch) return false;
    const opening = blockMatch[0].match(/^<figure\b[^>]*>/i)?.[0] || '';
    if (!opening) return false;

    const replacementOpening = rewriteMediaOpeningTag(opening, figure);
    const replacementBlock = blockMatch[0].replace(opening, replacementOpening);
    bodyEditor.value = bodyEditor.value.slice(0, blockMatch.index) + replacementBlock + bodyEditor.value.slice(blockMatch.index + blockMatch[0].length);
    bodyEditor.dispatchEvent(new Event('input', { bubbles:true }));
    return true;
  }

  function flushPreviewMediaLayoutsToSource() {
    // Visual media nodes already project the original canonical HTML. The
    // preview is read-only in visual mode, so do not rewrite its DOM back
    // into the source and break the visual undo history during Save.
    if(crepeSession || !previewContent || !bodyEditor) return false;
    const figures = [...previewContent.querySelectorAll('figure.article-inline-image, figure.article-inline-video')];
    if (!figures.length) return false;

    let changed = false;
    for (const figure of figures) {
      if (!ensurePreviewMediaIdentity(figure)) continue;
      const blockMatch = mediaSourceBlockForFigure(figure);
      if (!blockMatch) continue;

      const opening = blockMatch[0].match(/^<figure\b[^>]*>/i)?.[0] || '';
      if (!opening) continue;

      const replacementOpening = rewriteMediaOpeningTag(opening, figure);
      if (!replacementOpening || replacementOpening === opening) continue;

      const replacementBlock = blockMatch[0].replace(opening, replacementOpening);
      bodyEditor.value = bodyEditor.value.slice(0, blockMatch.index) + replacementBlock + bodyEditor.value.slice(blockMatch.index + blockMatch[0].length);
      changed = true;
    }
    return changed;
  }

  function snappedMediaWidth(value, flow) {
    const max = flow === 'wrap' ? 60 : 100;
    let width = Math.max(25, Math.min(max, value));
    const stops = flow === 'wrap' ? [33, 50, 60] : [33, 50, 66, 100];
    const snap = stops.find(stop => Math.abs(stop - width) <= 1.4);
    if (snap !== undefined) width = snap;
    return Math.round(width * 10) / 10;
  }

  function syncPreviewMediaTools(figure) {
    const toolbar = figure?.querySelector(':scope > .writer-media-toolbar');
    const handle = figure?.querySelector(':scope > .writer-media-resize-handle');
    if (!toolbar) return;
    const layout = readPreviewMediaLayout(figure);
    toolbar.querySelectorAll('[data-media-layout]').forEach(button => {
      const mode = button.dataset.mediaLayout;
      const active = mode === 'full'
        ? layout.flow === 'break' && layout.width >= 99.5
        : mode === 'break'
          ? layout.flow === 'break' && layout.width < 99.5
          : mode === 'wrap-left'
            ? layout.flow === 'wrap' && layout.align === 'left'
            : layout.flow === 'wrap' && layout.align === 'right';
      button.setAttribute('aria-pressed', String(active));
    });
    const label = toolbar.querySelector('[data-media-width-label]');
    if (label) label.textContent = Math.round(layout.width) + '%';
    if (handle) {
      handle.classList.toggle('is-left-handle', layout.align === 'right');
      handle.setAttribute('aria-label', 'Resize media, currently ' + Math.round(layout.width) + ' percent width');
    }
  }

  function hydratePreviewMediaTools() {
    if (!previewContent) return;
    previewContent.querySelectorAll('figure.article-inline-image, figure.article-inline-video').forEach(figure => {
      applyPreviewMediaLayout(figure, readPreviewMediaLayout(figure));
      if (figure.dataset.writerMediaTools === 'ready') {
        syncPreviewMediaTools(figure);
        return;
      }
      figure.dataset.writerMediaTools = 'ready';

      const toolbar = document.createElement('div');
      toolbar.className = 'writer-media-toolbar';
      toolbar.setAttribute('role', 'toolbar');
      toolbar.setAttribute('aria-label', 'Media layout');
      toolbar.innerHTML = [
        '<button type="button" data-media-layout="break" aria-pressed="false" title="Keep text above and below">Break</button>',
        '<button type="button" data-media-layout="wrap-left" aria-pressed="false" title="Wrap text on the right">Wrap L</button>',
        '<button type="button" data-media-layout="wrap-right" aria-pressed="false" title="Wrap text on the left">Wrap R</button>',
        '<button type="button" data-media-layout="full" aria-pressed="false" title="Full article width">Full</button>',
        '<span data-media-width-label aria-hidden="true"></span>'
      ].join('');

      const handle = document.createElement('button');
      handle.type = 'button';
      handle.className = 'writer-media-resize-handle';
      handle.title = 'Drag to resize';
      handle.innerHTML = '<span aria-hidden="true"></span>';

      figure.append(toolbar, handle);
      syncPreviewMediaTools(figure);

      toolbar.addEventListener('pointerdown', event => event.stopPropagation());
      toolbar.addEventListener('click', event => {
        event.stopPropagation();
        const button = event.target.closest('[data-media-layout]');
        if (!button) return;

        ensurePreviewMediaIdentity(figure);
        const current = readPreviewMediaLayout(figure);
        let next = { ...current };
        if (button.dataset.mediaLayout === 'full') {
          next = { flow:'break', align:'center', width:100 };
        } else if (button.dataset.mediaLayout === 'break') {
          next = { flow:'break', align:'center', width:Math.min(100, current.width) };
        } else if (button.dataset.mediaLayout === 'wrap-left') {
          next = { flow:'wrap', align:'left', width:current.width > 60 ? 50 : current.width };
        } else if (button.dataset.mediaLayout === 'wrap-right') {
          next = { flow:'wrap', align:'right', width:current.width > 60 ? 50 : current.width };
        }
        applyPreviewMediaLayout(figure, next);
        persistPreviewMediaLayout(figure);
      });

      handle.addEventListener('click', event => event.stopPropagation());
      handle.addEventListener('pointerdown', event => {
        event.preventDefault();
        event.stopPropagation();
        ensurePreviewMediaIdentity(figure);

        const contentRect = previewContent.getBoundingClientRect();
        const figureRect = figure.getBoundingClientRect();
        const current = readPreviewMediaLayout(figure);
        const startWidth = Math.max(25, Math.min(current.flow === 'wrap' ? 60 : 100, (figureRect.width / contentRect.width) * 100));
        const startX = event.clientX;
        const multiplier = current.align === 'center' ? 2 : current.align === 'right' ? -1 : 1;

        figure.classList.add('is-resizing');
        handle.setPointerCapture?.(event.pointerId);

        const move = moveEvent => {
          const deltaPercent = ((moveEvent.clientX - startX) / contentRect.width) * 100 * multiplier;
          const width = snappedMediaWidth(startWidth + deltaPercent, current.flow);
          applyPreviewMediaLayout(figure, { ...current, width });
        };
        const finish = finishEvent => {
          handle.releasePointerCapture?.(event.pointerId);
          handle.removeEventListener('pointermove', move);
          handle.removeEventListener('pointerup', finish);
          handle.removeEventListener('pointercancel', finish);
          figure.classList.remove('is-resizing');
          persistPreviewMediaLayout(figure);
          finishEvent?.stopPropagation?.();
        };

        handle.addEventListener('pointermove', move);
        handle.addEventListener('pointerup', finish);
        handle.addEventListener('pointercancel', finish);
      });
    });
  }

  function videoControlIcon(kind) {
    if (kind === 'play') return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"></path></svg>';
    if (kind === 'pause') return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"></path></svg>';
    if (kind === 'sound') return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zm11.5 3a3.5 3.5 0 0 0-1.5-2.87v5.74A3.5 3.5 0 0 0 15.5 12zm0-6.18v2.06A5.5 5.5 0 0 1 18 12a5.5 5.5 0 0 1-2.5 4.12v2.06A7.5 7.5 0 0 0 20 12a7.5 7.5 0 0 0-4.5-6.18z"></path></svg>';
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zm12.6 3 2.2-2.2-1.4-1.4-2.2 2.2L13 8.4 11.6 9.8l2.2 2.2-2.2 2.2 1.4 1.4 2.2-2.2 2.2 2.2 1.4-1.4z"></path></svg>';
  }

  function hydratePreviewVideos() {
    if (!previewContent) return;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    previewContent.querySelectorAll('figure.article-inline-video').forEach(figure => {
      const video = figure.querySelector('video');
      if (!video) return;

      let stage = figure.querySelector('.article-inline-video-stage');
      if (!stage) {
        stage = document.createElement('div');
        stage.className = 'article-inline-video-stage';
        video.before(stage);
        stage.appendChild(video);
      }

      video.controls = false;
      video.removeAttribute('controls');
      video.loop = true;
      video.muted = true;
      video.defaultMuted = true;
      video.playsInline = true;
      video.setAttribute('loop', '');
      video.setAttribute('muted', '');
      video.setAttribute('playsinline', '');
      video.setAttribute('autoplay', '');
      video.tabIndex = 0;

      if (figure.dataset.writerVideoUi === 'ready') return;
      figure.dataset.writerVideoUi = 'ready';

      const controls = document.createElement('div');
      controls.className = 'article-inline-video-controls';
      controls.innerHTML = `
        <button type="button" class="article-inline-video-control" data-video-play aria-label="Pause video" title="Pause">${videoControlIcon('pause')}</button>
        <button type="button" class="article-inline-video-control" data-video-sound aria-label="Turn sound on" title="Sound on">${videoControlIcon('muted')}</button>
      `;
      stage.appendChild(controls);

      const seek = document.createElement("input");
      seek.type = "range";
      seek.className = "article-inline-video-seek";
      seek.setAttribute("aria-label", "Seek through video");
      seek.setAttribute("aria-valuetext", "Timeline unavailable");
      seek.min = "0";
      seek.max = "1000";
      seek.step = "1";
      seek.value = "0";
      seek.disabled = true;
      stage.appendChild(seek);

      const playButton = controls.querySelector('[data-video-play]');
      const soundButton = controls.querySelector('[data-video-sound]');

      let isSeeking = false;
      const formatVideoTime = seconds => {
          const total = Math.floor(Math.max(0, Number(seconds) || 0));
          return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
      };
      const updateSeek = () => {
          const duration = video.duration;
          const canSeek = Number.isFinite(duration) && duration > 0;
          seek.disabled = !canSeek;
          const fraction = canSeek
              ? Math.min(1, Math.max(0, isSeeking ? Number(seek.value) / 1000 : (video.currentTime || 0) / duration))
              : 0;
          seek.value = String(Math.round(fraction * 1000));
          seek.style.setProperty("--video-seek-progress", (fraction * 100) + "%");
          seek.setAttribute("aria-valuetext", canSeek
              ? formatVideoTime(fraction * duration) + " of " + formatVideoTime(duration)
              : "Timeline unavailable");
      };
      const endSeeking = () => { isSeeking = false; updateSeek(); };
      seek.addEventListener("pointerdown", () => { isSeeking = true; });
      seek.addEventListener("pointerup", endSeeking);
      seek.addEventListener("pointercancel", endSeeking);
      seek.addEventListener("blur", endSeeking);
      seek.addEventListener("input", event => {
          event.stopPropagation();
          const duration = video.duration;
          if (!Number.isFinite(duration) || duration <= 0) return;
          try { video.currentTime = duration * Math.min(1, Math.max(0, Number(seek.value) / 1000)); } catch {}
          updateSeek();
      });
      seek.addEventListener("click", event => event.stopPropagation());

      const sync = () => {
        const paused = video.paused;
        figure.classList.toggle('is-paused', paused);
        figure.classList.toggle('is-muted', video.muted);
        playButton.innerHTML = videoControlIcon(paused ? 'play' : 'pause');
        playButton.setAttribute('aria-label', paused ? 'Play video' : 'Pause video');
        playButton.title = paused ? 'Play' : 'Pause';
        soundButton.innerHTML = videoControlIcon(video.muted ? 'muted' : 'sound');
        soundButton.setAttribute('aria-label', video.muted ? 'Turn sound on' : 'Mute video');
        soundButton.title = video.muted ? 'Sound on' : 'Mute';
        updateSeek();
      };

      const togglePlay = () => {
        if (video.paused) video.play().catch(() => {});
        else video.pause();
      };

      playButton.addEventListener('click', event => {
        event.stopPropagation();
        togglePlay();
      });
      soundButton.addEventListener('click', event => {
        event.stopPropagation();
        video.muted = !video.muted;
        if (video.paused) video.play().catch(() => {});
        sync();
      });
      video.addEventListener('click', togglePlay);
      ["timeupdate", "loadedmetadata", "durationchange", "seeked", "emptied"].forEach(name => {
          video.addEventListener(name, updateSeek);
      });
      video.addEventListener('play', sync);
      video.addEventListener('pause', sync);
      video.addEventListener('volumechange', sync);
      video.addEventListener('keydown', event => {
        if (event.key === ' ' || event.key === 'Enter') {
          event.preventDefault();
          togglePlay();
        } else if (event.key.toLowerCase() === 'm') {
          event.preventDefault();
          video.muted = !video.muted;
          sync();
        }
      });

      if (reducedMotion) video.pause();
      else video.play().catch(() => {});
      sync();
    });
  }


  function markdownTableRanges(text = bodyEditor.value) {
    const source = String(text || '').replace(/\r\n?/g, '\n');
    const lines = source.split('\n');
    const starts = [];
    let cursor = 0;
    lines.forEach((line, index) => {
      starts[index] = cursor;
      cursor += line.length + (index < lines.length - 1 ? 1 : 0);
    });

    const ranges = [];
    let i = 0;
    while (i < lines.length - 1) {
      if (!lines[i].includes('|') || !isTableSeparator(lines[i + 1])) {
        i += 1;
        continue;
      }

      const startLine = i;
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) i += 1;
      const endLine = Math.max(startLine + 1, i - 1);
      ranges.push({
        start: starts[startLine],
        end: starts[endLine] + lines[endLine].length
      });
    }
    return ranges;
  }

  function plainTableCell(value) {
    return String(value || '')
      .replace(/\u00a0/g, ' ')
      .replace(/\s*\n+\s*/g, ' ')
      .replace(/\|/g, '\\|')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function markdownFromPreviewTable(table) {
    const headers = [...table.querySelectorAll('thead th')].map(cell => plainTableCell(cell.textContent));
    if (headers.length < 2) return '';
    const rows = [...table.querySelectorAll('tbody tr')].map(row => {
      const cells = [...row.querySelectorAll('td')].map(cell => plainTableCell(cell.textContent));
      while (cells.length < headers.length) cells.push('');
      return cells.slice(0, headers.length);
    });
    return [
      '| ' + headers.join(' | ') + ' |',
      '| ' + headers.map(() => '---').join(' | ') + ' |',
      ...rows.map(row => '| ' + row.join(' | ') + ' |')
    ].join('\n');
  }

  function persistPreviewTable(table) {
    const index = Number(table?.dataset.writerTableIndex);
    if (!Number.isInteger(index) || index < 0) return false;
    const ranges = markdownTableRanges();
    const range = ranges[index];
    const markdown = markdownFromPreviewTable(table);
    if (!range || !markdown) return false;

    bodyEditor.value = bodyEditor.value.slice(0, range.start) + markdown + bodyEditor.value.slice(range.end);
    scheduleAutosave();
    return true;
  }

  function setPreviewTableEditing(shell, enabled) {
    const table = shell?.querySelector('table[data-writer-table-index]');
    if (!table) return;
    shell.classList.toggle('is-editing', enabled);
    table.querySelectorAll('th,td').forEach(cell => {
      if (enabled) {
        cell.setAttribute('contenteditable', 'plaintext-only');
        cell.setAttribute('spellcheck', 'true');
      } else {
        cell.removeAttribute('contenteditable');
        cell.removeAttribute('spellcheck');
      }
    });
    const button = shell.querySelector('[data-preview-table-edit]');
    if (button) button.textContent = enabled ? 'Done' : 'Edit cells';
    if (!enabled) updatePreview();
  }

  function hydratePreviewTables() {
    if (!previewContent) return;
    previewContent.querySelectorAll('table[data-writer-table-index]').forEach(table => {
      if (table.closest('.writer-preview-table-shell')) return;

      const shell = document.createElement('div');
      shell.className = 'writer-preview-table-shell';
      table.replaceWith(shell);
      shell.append(table);

      const tools = document.createElement('div');
      tools.className = 'writer-preview-block-tools writer-preview-table-tools';
      tools.innerHTML = '<span>Table</span><button type="button" data-preview-table-edit>Edit cells</button>';
      shell.prepend(tools);

      tools.querySelector('[data-preview-table-edit]').addEventListener('click', event => {
        event.stopPropagation();
        setPreviewTableEditing(shell, !shell.classList.contains('is-editing'));
      });

      // Update the single Markdown source before any navigation or save can
      // occur. Only the existing local-storage write remains debounced.
      table.addEventListener('input', () => persistPreviewTable(table));

      table.addEventListener('keydown', event => {
        if (event.key === 'Escape' && shell.classList.contains('is-editing')) {
          event.preventDefault();
          setPreviewTableEditing(shell, false);
        }
      });
    });
  }

  function previewHtmlCode(section) {
    const clone = section.cloneNode(true);
    clone.removeAttribute('data-writer-html-block-id');
    clone.removeAttribute('contenteditable');
    clone.removeAttribute('spellcheck');
    clone.querySelectorAll('[contenteditable]').forEach(node => node.removeAttribute('contenteditable'));
    clone.querySelectorAll('[spellcheck]').forEach(node => node.removeAttribute('spellcheck'));
    return clone.outerHTML.trim();
  }

  function persistPreviewHtmlVisual(section) {
    const id = section?.dataset.writerHtmlBlockId || '';
    const block = htmlBlocks.get(id);
    if (!block) return false;
    block.code = previewHtmlCode(section);
    const shell = section.closest('.writer-preview-html-shell');
    if (shell) shell._writerHtmlSourceCode = block.code;
    scheduleAutosave();
    return true;
  }

  function setPreviewHtmlEditing(shell, enabled) {
    const section = shell?.querySelector('section[data-writer-html-block-id]');
    if (!section) return;
    shell.classList.toggle('is-editing', enabled);
    if (enabled) {
      section.setAttribute('contenteditable', 'true');
      section.setAttribute('spellcheck', 'true');
      section.focus({ preventScroll: true });
    } else {
      section.removeAttribute('contenteditable');
      section.removeAttribute('spellcheck');
    }

    const button = shell.querySelector('[data-preview-html-visual-edit]');
    if (button) button.textContent = enabled ? 'Done' : 'Edit visually';
  }

  function previewTalePortraitNodes(section, side) {
    const frame = section?.querySelector('.codec-portrait[data-portrait-side="' + side + '"]') ||
      section?.querySelector(side === 'a' ? '.fc-left .fc-portrait' : '.fc-right .fc-portrait');
    const root = frame?.parentElement;
    const image = frame?.querySelector('img[data-portrait-source], img');
    return { root, frame, image };
  }

  function renderPreviewTalePortrait(section, side, crop) {
    const { frame, image } = previewTalePortraitNodes(section, side);
    if (!frame || !image) return false;
    image.dataset.portraitX = String(crop.x);
    image.dataset.portraitY = String(crop.y);
    image.dataset.portraitZoom = String(crop.zoom);
    return Boolean(window.MatlockPortraitCrop?.render?.(image, {
      x: crop.x,
      y: crop.y,
      zoom: crop.zoom,
      frame
    }));
  }

  function persistPreviewTalePortrait(section, blockId, side, crop) {
    const saved = updateTalePortraitConfig(blockId, side, crop);
    if (!saved) return null;
    section.dataset.writerConfig = encodedStructuredConfig(saved.config);
    renderPreviewTalePortrait(section, side, saved.portrait);
    const shell = section.closest('.writer-preview-html-shell');
    const block = htmlBlocks.get(blockId);
    if (shell && block) shell._writerHtmlSourceCode = block.code;
    return saved;
  }

  function taleCropDelta(frame, dx, dy) {
    const canvas = frame?.querySelector('canvas.matlock-portrait-canvas');
    let render = null;
    try { render = JSON.parse(canvas?.dataset?.portraitRender || 'null'); } catch {}
    const frameWidth = Math.max(1, Number(render?.frameWidth) || frame?.getBoundingClientRect().width || 1);
    const frameHeight = Math.max(1, Number(render?.frameHeight) || frame?.getBoundingClientRect().height || 1);
    const maxShiftX = Math.max(0, ((Number(render?.drawWidth) || frameWidth) - frameWidth) / 2);
    const maxShiftY = Math.max(0, ((Number(render?.drawHeight) || frameHeight) - frameHeight) / 2);
    return {
      x: maxShiftX > 0.5 ? (dx / maxShiftX) * 50 : 0,
      y: maxShiftY > 0.5 ? (dy / maxShiftY) * 50 : 0
    };
  }

  function setPreviewTaleEditing(shell, enabled) {
    const section = shell?.querySelector('section[data-writer-html-block-id][data-writer-block="tale"]');
    if (!section) return false;
    const blockId = section.dataset.writerHtmlBlockId || '';
    const block = htmlBlocks.get(blockId);
    const meta = structuredMeta(block?.code);
    if (!block || meta?.type !== 'tale') return false;

    if (!enabled) {
      const session = shell._writerTaleCropSession;
      if (session) {
        for (const side of ['a','b']) {
          persistPreviewTalePortrait(section, blockId, side, session.crops[side]);
        }
      }
      shell._writerTaleCropSession = null;
      shell.classList.remove('is-editing','is-tale-portrait-editing');
      section.removeAttribute('data-tale-portrait-editing');
      shell.querySelector('[data-tale-crop-controls]')?.remove();
      const editButton = shell.querySelector('[data-preview-html-visual-edit]');
      const label = shell.querySelector('.writer-preview-block-tools>span');
      if (editButton) editButton.textContent = 'Edit visually';
      if (label) label.textContent = block.label;
      scheduleAutosave();
      updatePreview();
      showToast('Portrait placement saved.');
      return true;
    }

    if (shell._writerTaleCropSession) return true;

    const config = normalizeTaleConfig(meta.config);
    const session = {
      crops: {
        a: { ...normalizeTalePortrait(config.a) },
        b: { ...normalizeTalePortrait(config.b) }
      },
      drag: null
    };
    shell._writerTaleCropSession = session;
    shell.classList.add('is-editing','is-tale-portrait-editing');
    section.removeAttribute('contenteditable');
    section.removeAttribute('spellcheck');
    section.dataset.talePortraitEditing = 'true';

    const tools = shell.querySelector('.writer-preview-block-tools');
    const label = tools?.querySelector(':scope>span');
    const editButton = tools?.querySelector('[data-preview-html-visual-edit]');
    if (label) label.textContent = 'PORTRAIT POSITIONING';
    if (editButton) editButton.textContent = 'Done';

    const panel = document.createElement('div');
    panel.className = 'writer-tale-crop-controls';
    panel.dataset.taleCropControls = 'true';
    panel.innerHTML =
      '<div class="writer-tale-crop-help">Drag the actual portraits to position them. These are the saved article crops.</div>'+
      '<div class="writer-tale-crop-grid">'+
      ['a','b'].map(side => {
        const fighter = config[side] || {};
        const crop = session.crops[side];
        return '<div class="writer-tale-crop-control" data-tale-crop-side="'+side+'">'+
          '<strong>'+escapeHtml(fighter.name || (side === 'a' ? 'Fighter A' : 'Fighter B'))+'</strong>'+
          '<label><span>Zoom</span><input type="range" min="100" max="200" step="1" value="'+crop.zoom+'" data-tale-preview-zoom="'+side+'"></label>'+
          '<button type="button" data-tale-preview-reset="'+side+'">Reset</button>'+
        '</div>';
      }).join('')+
      '</div>';
    shell.append(panel);

    const clamp = (value,min,max) => Math.max(min,Math.min(max,value));

    for (const side of ['a','b']) {
      const { frame, image } = previewTalePortraitNodes(section, side);
      if (!frame || !image) continue;
      frame.dataset.editablePortrait = 'true';
      frame.tabIndex = 0;
      frame.setAttribute('aria-label','Drag to position '+(config[side]?.name || 'fighter')+' portrait');
      renderPreviewTalePortrait(section, side, session.crops[side]);

      frame.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        frame.setPointerCapture?.(event.pointerId);
        session.drag = {
          side,
          pointerId:event.pointerId,
          startClientX:event.clientX,
          startClientY:event.clientY,
          start:{...session.crops[side]}
        };
        frame.classList.add('is-positioning');
      });

      frame.addEventListener('pointermove', event => {
        const drag = session.drag;
        if (!drag || drag.side !== side || drag.pointerId !== event.pointerId) return;
        event.preventDefault();
        const delta = taleCropDelta(
          frame,
          event.clientX - drag.startClientX,
          event.clientY - drag.startClientY
        );
        const next = session.crops[side];
        next.x = Math.round(clamp(drag.start.x + delta.x,0,100) * 10) / 10;
        next.y = Math.round(clamp(drag.start.y + delta.y,0,100) * 10) / 10;
        renderPreviewTalePortrait(section, side, next);
      });

      const finishDrag = event => {
        const drag = session.drag;
        if (!drag || drag.side !== side || (event?.pointerId != null && drag.pointerId !== event.pointerId)) return;
        frame.classList.remove('is-positioning');
        session.drag = null;
        persistPreviewTalePortrait(section, blockId, side, session.crops[side]);
      };
      frame.addEventListener('pointerup', finishDrag);
      frame.addEventListener('pointercancel', finishDrag);

      const zoom = panel.querySelector('[data-tale-preview-zoom="'+side+'"]');
      zoom?.addEventListener('input', () => {
        session.crops[side].zoom = clamp(Number(zoom.value)||100,100,200);
        renderPreviewTalePortrait(section, side, session.crops[side]);
      });
      zoom?.addEventListener('change', () => {
        persistPreviewTalePortrait(section, blockId, side, session.crops[side]);
      });

      panel.querySelector('[data-tale-preview-reset="'+side+'"]')?.addEventListener('click', () => {
        session.crops[side] = {x:50,y:50,zoom:100};
        if (zoom) zoom.value = '100';
        renderPreviewTalePortrait(section, side, session.crops[side]);
        persistPreviewTalePortrait(section, blockId, side, session.crops[side]);
      });
    }

    return true;
  }

  function hydratePreviewHtmlVisuals() {
    if (!previewContent) return;
    previewContent.querySelectorAll('section[data-writer-html-block-id]').forEach(section => {
      if (section.closest('.writer-preview-html-shell')) return;

      const id = section.dataset.writerHtmlBlockId || '';
      const block = htmlBlocks.get(id);
      if (!block) return;

      const shell = document.createElement('div');
      shell.className = 'writer-preview-html-shell';
      shell._writerHtmlSourceCode = block.code;
      section.replaceWith(shell);
      shell.append(section);

      const tools = document.createElement('div');
      tools.className = 'writer-preview-block-tools writer-preview-html-tools';
      tools.innerHTML = '<span>' + escapeHtml(block.label) + '</span><button type="button" data-preview-html-visual-edit>Edit visually</button><button type="button" data-preview-html-source-edit>Edit HTML</button>';
      shell.prepend(tools);

      tools.querySelector('[data-preview-html-visual-edit]').addEventListener('click', event => {
        event.stopPropagation();
        const meta = structuredMeta(block.code);
        if (meta?.type === 'tale') {
          setPreviewTaleEditing(shell, !shell.classList.contains('is-tale-portrait-editing'));
          return;
        }
        // Structured graphics must update their saved configuration as well as markup.
        if (meta && openStructuredBlockById(id)) return;
        setPreviewHtmlEditing(shell, !shell.classList.contains('is-editing'));
      });

      tools.querySelector('[data-preview-html-source-edit]').addEventListener('click', event => {
        event.stopPropagation();
        if (shell.classList.contains('is-tale-portrait-editing')) setPreviewTaleEditing(shell, false);
        else if (shell.classList.contains('is-editing')) setPreviewHtmlEditing(shell, false);
        openHtmlDialog(id);
      });

      // Save generic HTML edits to their existing block immediately.
      section.addEventListener('input', () => persistPreviewHtmlVisual(section));

      section.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || !shell.classList.contains('is-editing')) return;
        event.preventDefault();
        if (shell.classList.contains('is-tale-portrait-editing')) setPreviewTaleEditing(shell, false);
        else setPreviewHtmlEditing(shell, false);
      });

      section.addEventListener('click', event => {
        if (!shell.classList.contains('is-editing')) return;
        const link = event.target.closest('a[href]');
        if (link) event.preventDefault();
      });

      if (structuredMeta(block.code)?.type === 'tale') {
        window.MatlockPortraitCrop?.hydrate?.(section);
      }
    });
  }

  let renderedPreviewBody = null;
  let renderedPreviewWordCount = 0;

  function updatePreview() {
    guardCrepeHost();
    const membersBanner = app.querySelector('[data-members-preview-banner]');
    if (membersBanner) membersBanner.hidden = !Boolean(fields.membersOnly?.checked);
    const title = fields.title.value.trim() || 'Untitled article';
    const description = fields.description.value.trim();
    const category = fields.category.value.trim() || 'Breakdown';
    const date = (originalPublicationDate() || localInputToIso(fields.publishAt.value) || today()).slice(0, 10);
    const tags = fields.tags.value.split(',').map(v => v.trim()).filter(Boolean);
    const expandedBody = expandHtmlBlocks(bodyEditor.value, { preview: true });
    // Metadata-only refreshes reuse the count of the already-expanded body.
    const words = expandedBody === renderedPreviewBody ? renderedPreviewWordCount : countWords(expandedBody);
    const minutes = Math.max(1, Math.ceil(words / 200));

    const setPreviewText = (selector, value) => {
      const node = app.querySelector(selector);
      if (node && node.textContent !== String(value)) node.textContent = String(value);
      return node;
    };
    const previewTitle = setPreviewText('[data-preview-title]', title);
    const nextTitleClass = `post-title${title.length > 58 ? ' post-title-long' : title.length > 38 ? ' post-title-medium' : ''}`;
    if (previewTitle.className !== nextTitleClass) previewTitle.className = nextTitleClass;
    setPreviewText('[data-preview-breadcrumb]', title);
    setPreviewText('[data-preview-category]', category);
    const desc = app.querySelector('[data-preview-description]');
    if (desc.textContent !== description) desc.textContent = description;
    if (desc.hidden !== !description) desc.hidden = !description;
    setPreviewText('[data-preview-date]', formatDate(date));
    setPreviewText('[data-preview-read-time]', `${minutes} min read`);
    setPreviewText('[data-word-count]', `${words.toLocaleString()} ${words === 1 ? 'word' : 'words'}`);
    setPreviewText('[data-read-time]', `${minutes} min read`);
    setPreviewText('[data-title-count]', fields.title.value.length);
    setPreviewText('[data-description-count]', `${fields.description.value.length} / 160`);
    const metaSummary = app.querySelector('[data-meta-summary]');
    if (metaSummary) {
      const summaryBits = [category, formatDate(date)];
      if (fields.filename.value.trim()) summaryBits.push(fields.filename.value.trim().replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.md$/i, ''));
      const summary = summaryBits.filter(Boolean).join(' · ');
      if (metaSummary.textContent !== summary) metaSummary.textContent = summary;
    }

    const shell = app.querySelector('[data-preview-image-shell]');
    const image = app.querySelector('[data-preview-image]');
    const savedImageSrc = normalizeImagePath(fields.imagePath.value);
    const imageSrc = localImageUrl || savedImageSrc;
    if (shell.hidden !== !imageSrc) shell.hidden = !imageSrc;
    if (imageSrc) {
      const imageError = shell.querySelector('[data-preview-image-error]');
      image.alt = fields.imageAlt.value.trim() || title;
      image.style.objectPosition = fields.imagePosition.value || 'center center';

      if (localImageUrl) {
        clearFeaturedImageRetry();
        shell.classList.remove('is-loading', 'is-missing');
        if (imageError) imageError.hidden = true;
        image.dataset.writerCanonicalSource = '';
        if (image.src !== localImageUrl) image.src = localImageUrl;
      } else if (image.dataset.writerCanonicalSource !== savedImageSrc) {
        loadFeaturedImagePreview(image, shell, imageError, savedImageSrc);
      }
    } else if (image.dataset.writerCanonicalSource || image.hasAttribute('src')) {
      clearFeaturedImageRetry();
      image.dataset.writerCanonicalSource = '';
      image.removeAttribute('src');
      shell.classList.remove('is-loading', 'is-missing');
    }

    const spoiler = app.querySelector('[data-preview-spoiler]');
    if (spoiler.hidden !== !fields.spoilerWarning.checked) spoiler.hidden = !fields.spoilerWarning.checked;
    // Metadata and autosave updates must not touch the article DOM when the
    // rendered body is unchanged. Hydration also runs only on changed content.
    if (expandedBody !== renderedPreviewBody) {
      const textOnly = patchPreviewContent(renderMarkdown(expandedBody));
      if (!textOnly) {
      hydratePreviewImages();
      hydratePreviewVideos();
      hydratePreviewMediaTools();
      hydratePreviewTables();
      hydratePreviewHtmlVisuals();
      hydratePreviewXEmbeds();
      }
      renderedPreviewBody = expandedBody;
      renderedPreviewWordCount = words;
      renderHtmlBlockRail();
    }

    const topics = app.querySelector('[data-preview-topics]');
    const tagsElement = app.querySelector('[data-preview-tags]');
    const nextTags = tags.map(tag => `<li>${escapeHtml(tag)}</li>`).join('');
    if (tagsElement.innerHTML !== nextTags) tagsElement.innerHTML = nextTags;
    if (topics.hidden !== (tags.length === 0)) topics.hidden = tags.length === 0;
    suggestFilename();
    updateLiveLink();
  }

  function getState() {
    return {
      title: fields.title.value,
      description: fields.description.value,
      date: fields.date.value,
      category: fields.category.value,
      tags: fields.tags.value,
      imagePath: fields.imagePath.value,
      imageAlt: fields.imageAlt.value,
      imagePosition: fields.imagePosition.value,
      filename: fields.filename.value,
      publishAt: fields.publishAt.value,
      newsFeature: Boolean(fields.newsFeature?.checked),
      newsFeatureUntil: fields.newsFeatureUntil?.value || '',
      showToc: fields.showToc.checked,
      spoilerWarning: fields.spoilerWarning.checked,
      pinned: fields.pinned.checked,
      membersOnly: Boolean(fields.membersOnly?.checked),
      body: bodyEditor.value,
      htmlBlocks: [...htmlBlocks.values()].map(block => ({ ...block })),
      currentPath,
      currentSha,
      originalFrontmatter,
      currentPublished,
      savedAt: Date.now()
    };
  }

  function applyState(state, { remote = false } = {}) {
    leaveCrepe();
    fields.title.value = state.title || '';
    fields.description.value = state.description || '';
    fields.date.value = (state.date || today()).slice(0,10);
    fields.category.value = state.category || 'Breakdown';
    fields.tags.value = state.tags || '';
    fields.imagePath.value = state.imagePath || '';
    fields.imageAlt.value = state.imageAlt || '';
    fields.imagePosition.value = state.imagePosition || 'center center';
    fields.filename.value = state.filename || '';
    fields.publishAt.value = state.publishAt || '';
    if (fields.newsFeature) fields.newsFeature.checked = Boolean(state.newsFeature);
    if (fields.newsFeatureUntil) fields.newsFeatureUntil.value = state.newsFeatureUntil || '';
    fields.showToc.checked = Boolean(state.showToc);
    fields.spoilerWarning.checked = Boolean(state.spoilerWarning);
    fields.pinned.checked = Boolean(state.pinned);
    if (fields.membersOnly) fields.membersOnly.checked = Boolean(state.membersOnly);
    bodyEditor.value = prepareEditorBody(state.body || '', state.htmlBlocks || []);
    renderHtmlBlockRail();
    scheduleWriterAutoCorrectFighterRefresh(0);
    if (remote) {
      currentPath = state.currentPath || '';
      currentSha = state.currentSha || '';
      originalFrontmatter = state.originalFrontmatter || '';
      currentPublished = Boolean(state.currentPublished);
      filenameTouched = Boolean(currentPath || state.filename);
      fields.filename.disabled = Boolean(currentPath);
      dirty = false;
      updateSaveButtonLabel();
    }
    updatePreview();
    updateDocumentStatus();
  }

  function stateFromFile(text, path, sha) {
    const parsed = parseFrontmatter(text);
    const m = parsed.meta;
    const image = (m.image && typeof m.image === 'object') ? m.image : { path: typeof m.image === 'string' ? m.image : '' };
    return {
      title: m.title || '',
      description: m.description || '',
      date: publicationDates.draftCreated(m, path, today()).slice(0,10) || today(),
      category: m.category || (Array.isArray(m.categories) ? m.categories[0] : '') || 'Breakdown',
      tags: Array.isArray(m.tags) ? m.tags.join(', ') : (m.tags || ''),
      imagePath: image.path || '',
      imageAlt: image.alt || '',
      imagePosition: image.position || 'center center',
      filename: path.split('/').pop(),
      publishAt: isoToLocalInput(m.publish_at || ''),
      newsFeature: Boolean(m.news_feature),
      newsFeatureUntil: isoToLocalInput(m.news_feature_until || ''),
      showToc: Boolean(m.show_toc),
      spoilerWarning: Boolean(m.spoiler_warning),
      pinned: Boolean(m.pinned),
      membersOnly: Boolean(m.members_only),
      body: parsed.body.replace(/^\n+/, ''),
      currentPath: path,
      currentSha: sha,
      originalFrontmatter: parsed.frontmatter,
      currentPublished: m.published !== false
    };
  }

  function encodeBase64(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  }

  function decodeBase64(value) {
    const binary = atob(String(value || '').replace(/\n/g,''));
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  function isServerSession() {
  return githubCredential.startsWith('session:');
}

function setPublishingControls() {
  const editing = Boolean(editorView && !editorView.hidden);
  const active = editing && !saveInFlight && !imageUploadInFlight && !videoUploadInFlight;
  saveDraftButton.disabled = !active;
  publishButton.disabled = !active;
  scheduleButton.disabled = !active;
  uploadButton.disabled = !active || !selectedImageFile || !githubCredential;
}

function expireGithubConnection(message = 'GitHub session expired. Sign in again to save or publish.') {
  githubCredential = '';
  githubLogin = '';
  setPublishingControls(false);
  app.querySelector('[data-github-status]').textContent = 'GitHub session expired';
  const topConnect = app.querySelector('[data-github-connect]');
  if (topConnect) {
    topConnect.textContent = 'GitHub';
    topConnect.dataset.connected = 'false';
    topConnect.title = 'Connect GitHub';
  }
  window.dispatchEvent(new CustomEvent('matlock-writer:auth-expired'));
  showToast(message, 6000);
}

async function githubFetch(path, options = {}, requireAuth = false) {
  const method = options.method || 'GET';
  if (requireAuth && !githubCredential) throw new Error('Sign in with GitHub first.');

  let response;
  try {
    if (githubCredential && isServerSession()) {
      if (!authBase) throw new Error('Writer auth bridge is unavailable.');
      const id = githubCredential.slice('session:'.length);
      const headers = { Accept: 'application/json', 'X-Writer-Session': id, ...(options.headers || {}) };
      response = await fetch(`${authBase}/api/writer/github?path=${encodeURIComponent(path)}`, { ...options, method, headers, mode: 'cors' });
    } else {
      const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(options.headers || {}) };
      if (githubCredential) headers.Authorization = `Bearer ${githubCredential}`;
      response = await fetch(`https://api.github.com/repos/${repo}${path}`, { ...options, method, headers });
    }
  } catch (error) {
    if (error?.message === 'Writer auth bridge is unavailable.') throw error;
    throw new Error(navigator.onLine === false
      ? 'You appear to be offline. Check the local autosave status before closing Writer.'
      : 'Could not reach GitHub. Try again in a moment.');
  }

  if (!response.ok) {
    let message = `${response.status} ${response.statusText}`;
    try {
      const data = await response.json();
      if (data.message || data.error) message = data.message || data.error;
    } catch {}
    if (response.status === 401 && githubCredential) expireGithubConnection();
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}

  async function connectGitHub() {
  const credential = tokenInput.value.trim();
  if (!credential) { showToast('Sign in with GitHub or enter a fine-grained token.'); return; }
  const button = app.querySelector('[data-github-authorize]');
  button.disabled = true;
  button.textContent = 'Connecting…';
  try {
    githubCredential = credential;
    const info = await githubFetch('', {}, true);
    githubLogin = info.owner?.login || 'GitHub';
    tokenInput.value = '';
    if (connectDialog.open) connectDialog.close();
    app.querySelector('[data-github-status]').textContent = `Connected to ${repo} as ${githubLogin}`;
    const topConnect = app.querySelector('[data-github-connect]');
    if (topConnect) {
      topConnect.textContent = 'GitHub';
      topConnect.dataset.connected = 'true';
      topConnect.title = `GitHub connected as ${githubLogin}`;
    }
    setPublishingControls(true);
    window.dispatchEvent(new CustomEvent('matlock-writer:auth', { detail: { login: githubLogin } }));
    showToast('GitHub connected.');
    if (selectedImageFile && !imageUploadInFlight) uploadFeaturedImage();
  } catch (error) {
    githubCredential = '';
    setPublishingControls(false);
    showToast(`Could not connect: ${error.message}`, 5000);
  } finally {
    button.disabled = false;
    button.textContent = 'Connect with token';
  }
}

  function writerUrl(mode, path = '') {
    const url = new URL('/write/', location.origin);
    if (mode === 'new') url.searchParams.set('new', '1');
    if (mode === 'article' && path) url.searchParams.set('path', path);
    if (mode === 'media') url.searchParams.set('media', '1');
    return url.pathname + url.search;
  }

  function setWriterRoute(mode, { path = '', replace = false } = {}) {
    const target = writerUrl(mode, path);
    const current = location.pathname + location.search;
    if (target === current) return;
    history[replace ? 'replaceState' : 'pushState'](null, '', target);
  }

  function setWriterScreen(screen) {
    if (screen !== 'editor' && (crepeSession || crepeLoading)) leaveCrepe();
    app.dataset.writerScreen = screen;
    const editing = screen === 'editor';
    libraryView.hidden = screen !== 'library';
    editorView.hidden = !editing;
    if (mediaLibraryView) mediaLibraryView.hidden = screen !== 'media';
    setPublishingControls(Boolean(githubCredential));
  }


  const WRITER_POSITION_PREFIX = 'matlock-writer:position:';
  let writerPositionSaveTimer = 0;
  let writerPositionRestoring = false;
  let writerEditorWasFocused = false;
  let writerPositionMemoryInitialized = false;

  const writerPreviewPane = app.querySelector('.writer-preview-pane');
  const writerPositionRestoreFocusOnReload = (() => {
    try { return performance.getEntriesByType('navigation')[0]?.type === 'reload'; }
    catch { return false; }
  })();

  function writerPositionKey(path = currentPath) {
    return WRITER_POSITION_PREFIX + encodeURIComponent(path || 'new');
  }

  function clearWriterPositionFor(path = '') {
    try { localStorage.removeItem(writerPositionKey(path)); } catch {}
  }

  function readWriterPosition() {
    try {
      const saved = JSON.parse(localStorage.getItem(writerPositionKey()) || 'null');
      return saved && saved.version === 1 ? saved : null;
    } catch { return null; }
  }

  function captureWriterPreviewAnchor() {
    if (!writerPreviewPane || !previewContent || !writerPreviewPane.clientHeight) {
      return { index: -1, offset: 0 };
    }
    const paneRect = writerPreviewPane.getBoundingClientRect();
    const children = [...previewContent.children];
    const index = children.findIndex(child => {
      const rect = child.getBoundingClientRect();
      return rect.bottom > paneRect.top + 8 && rect.top < paneRect.bottom - 8;
    });
    if (index < 0) return { index: -1, offset: 0 };
    return {
      index,
      offset: children[index].getBoundingClientRect().top - paneRect.top
    };
  }

  function saveWriterPositionNow() {
    window.clearTimeout(writerPositionSaveTimer);
    writerPositionSaveTimer = 0;
    if (!app.dataset.writerLayoutReady || writerPositionRestoring || app.dataset.writerScreen !== 'editor') return;

    const previous = readWriterPosition() || {};
    const previewVisible = Boolean(writerPreviewPane?.clientHeight);
    const anchor = previewVisible ? captureWriterPreviewAnchor() : {
      index: Number(previous.previewAnchorIndex ?? -1),
      offset: Number(previous.previewAnchorOffset ?? 0)
    };
    const saved = {
      ...previous,
      version: 1,
      editorScrollTop: bodyEditor.scrollTop,
      editorScrollLeft: bodyEditor.scrollLeft,
      selectionStart: bodyEditor.selectionStart,
      selectionEnd: bodyEditor.selectionEnd,
      selectionDirection: bodyEditor.selectionDirection || 'none',
      editorFocused: writerEditorWasFocused || document.activeElement === bodyEditor,
      previewScrollTop: previewVisible ? writerPreviewPane.scrollTop : Number(previous.previewScrollTop) || 0,
      previewScrollLeft: previewVisible ? writerPreviewPane.scrollLeft : Number(previous.previewScrollLeft) || 0,
      previewAnchorIndex: anchor.index,
      previewAnchorOffset: anchor.offset,
      savedAt: Date.now()
    };

    try { localStorage.setItem(writerPositionKey(), JSON.stringify(saved)); } catch {}
  }

  function scheduleWriterPositionSave() {
    if (writerPositionRestoring || app.dataset.writerScreen !== 'editor') return;
    window.clearTimeout(writerPositionSaveTimer);
    writerPositionSaveTimer = window.setTimeout(saveWriterPositionNow, 90);
  }

  function restoreWriterPosition() {
    if (!app.dataset.writerLayoutReady) return;
    const key = writerPositionKey();
    const saved = readWriterPosition();
    if (!saved) return;

    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      if (app.dataset.writerScreen !== 'editor' || writerPositionKey() !== key) return;
      writerPositionRestoring = true;

      if (saved.editorFocused && writerPositionRestoreFocusOnReload) {
        bodyEditor.focus({ preventScroll: true });
        writerEditorWasFocused = true;
      }

      const selectionLength = bodyEditor.value.length;
      const start = Math.max(0, Math.min(selectionLength, Number(saved.selectionStart) || 0));
      const end = Math.max(start, Math.min(selectionLength, Number(saved.selectionEnd) || 0));
      try { bodyEditor.setSelectionRange(start, end, saved.selectionDirection || 'none'); } catch {}

      const editorMax = Math.max(0, bodyEditor.scrollHeight - bodyEditor.clientHeight);
      bodyEditor.scrollTop = Math.max(0, Math.min(editorMax, Number(saved.editorScrollTop) || 0));
      bodyEditor.scrollLeft = Math.max(0, Number(saved.editorScrollLeft) || 0);

      if (writerPreviewPane?.clientHeight) {
        const previewMax = Math.max(0, writerPreviewPane.scrollHeight - writerPreviewPane.clientHeight);
        writerPreviewPane.scrollTop = Math.max(0, Math.min(previewMax, Number(saved.previewScrollTop) || 0));
        writerPreviewPane.scrollLeft = Math.max(0, Number(saved.previewScrollLeft) || 0);

        const anchor = Number(saved.previewAnchorIndex);
        const anchorOffset = Number(saved.previewAnchorOffset);
        const target = Number.isInteger(anchor) ? previewContent?.children[anchor] : null;
        if (target && Number.isFinite(anchorOffset)) {
          const paneTop = writerPreviewPane.getBoundingClientRect().top;
          const actualOffset = target.getBoundingClientRect().top - paneTop;
          const delta = actualOffset - anchorOffset;
          if (Math.abs(delta) > 1) {
            const max = Math.max(0, writerPreviewPane.scrollHeight - writerPreviewPane.clientHeight);
            writerPreviewPane.scrollTop = Math.max(0, Math.min(max, writerPreviewPane.scrollTop + delta));
          }
        }
      }

      window.requestAnimationFrame(() => { writerPositionRestoring = false; });
    }));
  }

  function initializeWriterPositionMemory() {
    if (writerPositionMemoryInitialized || !bodyEditor) return;
    writerPositionMemoryInitialized = true;
    window.addEventListener('matlock-writer:layout-ready', restoreWriterPosition);
    writerEditorWasFocused = document.activeElement === bodyEditor;

    bodyEditor.addEventListener('input', scheduleWriterPositionSave);
    bodyEditor.addEventListener('keyup', scheduleWriterPositionSave);
    bodyEditor.addEventListener('click', scheduleWriterPositionSave);
    bodyEditor.addEventListener('select', scheduleWriterPositionSave);
    bodyEditor.addEventListener('mouseup', scheduleWriterPositionSave);
    bodyEditor.addEventListener('scroll', scheduleWriterPositionSave, { passive: true });
    bodyEditor.addEventListener('focus', () => {
      writerEditorWasFocused = true;
      scheduleWriterPositionSave();
    });
    bodyEditor.addEventListener('blur', () => {
      writerEditorWasFocused = false;
      scheduleWriterPositionSave();
    });
    writerPreviewPane?.addEventListener('scroll', scheduleWriterPositionSave, { passive: true });
    app.querySelectorAll('[data-view]').forEach(button => {
      button.addEventListener('click', () => window.requestAnimationFrame(restoreWriterPosition));
    });
    window.addEventListener('beforeunload', saveWriterPositionNow);
    window.addEventListener('pagehide', saveWriterPositionNow);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') saveWriterPositionNow();
    });
  }

  function writerSaveNavigationBlocked() {
    if (!saveInFlight) return false;
    showToast('Wait for the current save to finish before switching articles. You can keep typing.');
    return true;
  }

  // A failed recovery write must never allow the editor to discard the only copy.
  function preserveDraftBeforeNavigation() {
    if (!dirty) return true;
    if (persistLocalAutosave()) return true;
    showToast('Local recovery is unavailable. Save to GitHub, download or copy your draft before leaving.', 8000);
    return false;
  }

  let writerNavigationEpoch = 0;

  function showLibrary({ updateRoute = true, replaceRoute = false } = {}) {
    if (writerSaveNavigationBlocked() || !preserveDraftBeforeNavigation()) return false;
    writerNavigationEpoch++;
    dirty = false;
    saveWriterPositionNow();
    setWriterScreen('library');
    setSaveState('Library');
    setDocumentStatus('Library');
    setLocalStatus('Local autosave ready', 'ready');
    if (updateRoute) setWriterRoute('library', { replace: replaceRoute });
    renderLibrary();
    return true;
  }

  function showEditor({ route = '', path = '', updateRoute = true, replaceRoute = false } = {}) {
    setWriterScreen('editor');
    if (updateRoute) {
      const mode = route || (path || currentPath ? 'article' : 'new');
      setWriterRoute(mode, { path: path || currentPath, replace: replaceRoute });
    }
    restoreWriterPosition();
    requestDefaultCrepe();
  }

  function localKey() { return `matlock-writer:${currentPath || 'new'}`; }

  function readLocalNewDraft() {
    try {
      const saved = JSON.parse(localStorage.getItem('matlock-writer:new') || 'null');
      if (!saved) return null;
      const hasWork = ((saved.title || '') + (saved.body || '')).trim();
      return hasWork ? saved : null;
    } catch {
      return null;
    }
  }

  function resumeLocalNewDraft({ updateRoute = true, replaceRoute = false } = {}) {
    if (writerSaveNavigationBlocked() || !preserveDraftBeforeNavigation()) return false;
    const saved = readLocalNewDraft();
    if (!saved) return false;
    writerNavigationEpoch++;
    clearLocalFeaturedPreview();
    currentPath = '';
    currentSha = '';
    originalFrontmatter = '';
    currentPublished = false;
    fields.filename.disabled = false;
    applyState({ ...saved, currentPath: '', currentSha: '', currentPublished: false }, { remote: true });
    filenameTouched = Boolean(saved.filename);
    dirty = true;
    setArticleDetailsOpen(false);
    showEditor({ route: 'new', updateRoute, replaceRoute });
    setSaveState('Local draft • unsaved to GitHub');
    setLocalStatus(saved.savedAt ? `Saved locally · ${new Date(saved.savedAt).toLocaleTimeString([], { hour:'numeric', minute:'2-digit' })}` : 'Saved locally', 'saved');
    return true;
  }

function persistLocalAutosave() {
  window.clearTimeout(autosaveTimer);
  autosaveTimer = 0;
  if (!dirty) return false;
  try {
    localStorage.setItem(localKey(), JSON.stringify(getState()));
    const stamp = new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
    setLocalStatus(`Saved locally · ${stamp}`, 'saved');
    return true;
  } catch {
    setLocalStatus('Local autosave unavailable — download or copy your draft', 'error');
    return false;
  }
}

function scheduleAutosave() {
  dirty = true;
  setSaveState('Unsaved changes');
  setLocalStatus('Saving locally…', 'working');
  window.clearTimeout(autosaveTimer);
  autosaveTimer = window.setTimeout(persistLocalAutosave, 500);
}

  function maybeRestoreLocal(key, remoteState = null) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return false;
      const saved = JSON.parse(raw);
      if (!saved || (remoteState && saved.currentPath !== remoteState.currentPath)) return false;
      const hasWork = [saved.title, saved.body, saved.description, saved.imagePath].some(value => String(value || '').trim());
      if (!hasWork) return false;
      const stale = Boolean(remoteState && saved.currentSha !== remoteState.currentSha);

      // Preserve the original revision identity. Never repair against a different
      // remote revision or silently rebase a local draft onto the new SHA.
      const repaired = repairSavedHtmlVisualState(saved, stale ? null : remoteState);
      if (stale && remoteState.currentPublished) repaired.state.currentPublished = true;
      applyState(repaired.state, { remote: Boolean(remoteState) });
      dirty = true;
      showEditor();
      setSaveState(stale ? 'Unsaved local changes • newer GitHub version exists' : repaired.recovered ? 'Local changes restored · visuals repaired' : 'Local changes restored');

      if (stale) {
        showToast('Recovered your local draft from an older GitHub version. Saving requires conflict review. Download or copy the draft to compare.' + (repaired.unresolved ? ' Some graphics still need recovery.' : ''), 10000);
      } else if (repaired.unresolved) {
        showToast(
          `Restored local changes. ${repaired.recovered ? repaired.recovered + ' visual' + (repaired.recovered === 1 ? '' : 's') + ' repaired. ' : ''}` +
          `${repaired.unresolved} local visual${repaired.unresolved === 1 ? '' : 's'} still need recovery.`,
          8000
        );
      } else if (repaired.recovered) {
        showToast(`Restored your local changes and repaired ${repaired.recovered} visual${repaired.recovered === 1 ? '' : 's'} from the GitHub copy.`, 6500);
      } else {
        showToast('Restored your unsaved local changes.');
      }
      return true;
    } catch { return false; }
  }

  function resetNewArticle({ template = '', updateRoute = true, replaceRoute = false, allowExistingLocal = false } = {}) {
    if (writerSaveNavigationBlocked()) return false;
    if (dirty) {
      if (!window.confirm('Start a new article and leave the current unsaved changes?')) return false;
      if (!preserveDraftBeforeNavigation()) return false;
    }
    const existingLocal = readLocalNewDraft();
    if (existingLocal && !allowExistingLocal) {
      showToast('A browser-only draft already exists. Resume or discard it from the Library before starting another.', 6000);
      showLibrary({ updateRoute: true });
      return false;
    }
    writerNavigationEpoch++;
    dirty = false;
    saveWriterPositionNow();
    clearWriterPositionFor('new');
    clearLocalFeaturedPreview();
    currentPath = '';
    currentSha = '';
    originalFrontmatter = '';
    currentPublished = false;
    filenameTouched = false;
    fields.filename.disabled = false;
    const initial = { date: today(), category: 'Breakdown', imagePosition: 'center center' };
    if (template && templateBodies[template]) {
      initial.category = templateBodies[template].category;
      initial.body = templateBodies[template].body;
    }
    applyState(initial, { remote: true });
    setArticleDetailsOpen(true);
    showEditor({ route: 'new', updateRoute, replaceRoute });
    setSaveState(template ? 'New article from template' : 'New article');
    setLocalStatus('Local autosave ready', 'ready');
    return true;
  }

  function articleStatus(meta) {
    if (meta.published !== false) return 'published';
    const when = meta.publish_at ? Date.parse(meta.publish_at) : NaN;
    return !Number.isNaN(when) && when > Date.now() ? 'scheduled' : 'draft';
  }

  function loadLibraryCache() {
    try { return JSON.parse(localStorage.getItem('matlock-writer:library-cache') || '{}'); } catch { return {}; }
  }

  function saveLibraryCache(cache) {
    try { localStorage.setItem('matlock-writer:library-cache', JSON.stringify(cache)); } catch {}
  }

  async function mapLimit(items, limit, worker) {
    const results = new Array(items.length);
    let index = 0;
    async function run() {
      while (index < items.length) {
        const i = index++;
        results[i] = await worker(items[i], i);
      }
    }
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
    return results;
  }

  async function loadLibrary({ hydrate = Boolean(githubCredential) } = {}) {
    libraryList.innerHTML = '<div class="writer-library-empty">Loading article library…</div>';
    try {
      const files = await githubFetch('/contents/_posts?ref=main');
      const markdownFiles = files.filter(item => item.type === 'file' && /\.md$/i.test(item.name)).sort((a,b) => b.name.localeCompare(a.name));
      const cache = loadLibraryCache();
      libraryEntries = markdownFiles.map(item => {
        const cached = cache[item.path];
        if (cached?.sha === item.sha) return { ...cached, path: item.path, name: item.name, sha: item.sha };
        return {
          path: item.path,
          name: item.name,
          sha: item.sha,
          title: item.name.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.md$/i,'').replace(/-/g,' '),
          date: item.name.slice(0,10),
          category: '', tags: [], imagePath: '', status: 'unknown', publishAt: '', editedAt: '', mediaRefs: []
        };
      });
      renderLibrary();
      if (hydrate) await hydrateLibrary();
    } catch (error) {
      libraryList.innerHTML = `<div class="writer-library-empty">Could not load articles: ${escapeHtml(error.message)}</div>`;
    }
  }

  async function hydrateLibrary() {
    if (!libraryEntries.length || !githubCredential) return;
    const cache = loadLibraryCache();
    const needs = libraryEntries.filter(entry => !cache[entry.path] || cache[entry.path].sha !== entry.sha || cache[entry.path].status === 'unknown' || !Array.isArray(cache[entry.path].mediaRefs) || !Object.prototype.hasOwnProperty.call(cache[entry.path], 'publicUrl'));
    if (!needs.length) { renderLibrary(); hydrateEditedTimes(); return; }

    await mapLimit(needs, 6, async entry => {
      try {
        const data = await githubFetch(`/contents/${encodeURIComponent(entry.path).replace(/%2F/g,'/')}?ref=main`);
        const parsed = parseFrontmatter(decodeBase64(data.content));
        const m = parsed.meta;
        const image = (m.image && typeof m.image === 'object') ? m.image : { path: typeof m.image === 'string' ? m.image : '' };
        const summary = {
          path: entry.path,
          name: entry.name,
          sha: data.sha || entry.sha,
          title: m.title || entry.title,
          description: m.description || '',
          date: String(m.date || entry.date).slice(0,10),
          publicUrl: publicationDates.publicUrl(m, entry.name),
          category: m.category || '',
          tags: Array.isArray(m.tags) ? m.tags : (m.tags ? [m.tags] : []),
          imagePath: image.path || '',
          status: articleStatus(m),
          publishAt: m.publish_at || '',
          editedAt: cache[entry.path]?.editedAt || '',
          mediaRefs: collectArticleMediaRefs({ imagePath: image.path || '', body: parsed.body || '' })
        };
        cache[entry.path] = summary;
        const idx = libraryEntries.findIndex(item => item.path === entry.path);
        if (idx >= 0) libraryEntries[idx] = summary;
      } catch {}
    });
    saveLibraryCache(cache);
    renderLibrary();
    hydrateEditedTimes();
  }

  async function hydrateEditedTimes() {
    if (!githubCredential) return;
    const cache = loadLibraryCache();
    const visible = filteredLibraryEntries().slice(0, 24).filter(entry => !entry.editedAt);
    await mapLimit(visible, 4, async entry => {
      try {
        const commits = await githubFetch(`/commits?path=${encodeURIComponent(entry.path)}&per_page=1`);
        const editedAt = commits?.[0]?.commit?.committer?.date || commits?.[0]?.commit?.author?.date || '';
        if (!editedAt) return;
        entry.editedAt = editedAt;
        if (cache[entry.path]) cache[entry.path].editedAt = editedAt;
      } catch {}
    });
    saveLibraryCache(cache);
    renderLibrary();
  }

  function localAutosaveForEntry(entry) {
    if (!entry?.path) return null;
    try {
      const raw = localStorage.getItem(`matlock-writer:${entry.path}`);
      if (!raw) return null;
      const saved = JSON.parse(raw);
      if (!saved || saved.currentPath !== entry.path) return null;
      // Only merge local metadata into the normal card when it was based on the
      // exact GitHub revision represented by this Library entry. A SHA mismatch
      // is a real remote/local conflict and must not silently masquerade as fresh.
      // A stale recovery remains visible in the library, but its metadata must
      // not replace the current remote metadata.
      if (entry.sha && saved.currentSha !== entry.sha) return { ...saved, staleRecovery: true };
      const hasWork = [
        saved.title,
        saved.body,
        saved.description,
        saved.imagePath
      ].some(value => String(value || '').trim());
      return hasWork ? saved : null;
    } catch {
      return null;
    }
  }

  function libraryDisplayEntry(entry) {
    const local = localAutosaveForEntry(entry);
    if (!local) return { ...entry, hasLocalChanges: false };
    if (local.staleRecovery) return { ...entry, hasLocalChanges: true, staleRecovery: true, localSavedAt: local.savedAt || 0 };

    const localTags = Array.isArray(local.tags)
      ? local.tags
      : String(local.tags || '').split(',').map(value => value.trim()).filter(Boolean);

    return {
      ...entry,
      title: Object.prototype.hasOwnProperty.call(local, 'title') ? local.title : entry.title,
      description: Object.prototype.hasOwnProperty.call(local, 'description') ? local.description : entry.description,
      date: Object.prototype.hasOwnProperty.call(local, 'date') ? local.date : entry.date,
      category: Object.prototype.hasOwnProperty.call(local, 'category') ? local.category : entry.category,
      tags: Object.prototype.hasOwnProperty.call(local, 'tags') ? localTags : entry.tags,
      imagePath: Object.prototype.hasOwnProperty.call(local, 'imagePath') ? local.imagePath : entry.imagePath,
      publishAt: Object.prototype.hasOwnProperty.call(local, 'publishAt') ? local.publishAt : entry.publishAt,
      mediaRefs: collectArticleMediaRefs({
        imagePath: Object.prototype.hasOwnProperty.call(local, 'imagePath') ? local.imagePath : entry.imagePath,
        body: Object.prototype.hasOwnProperty.call(local, 'body') ? local.body : ''
      }),
      hasLocalChanges: true,
      localSavedAt: local.savedAt || 0
    };
  }

  function filteredLibraryEntries() {
    const query = (librarySearch.value || '').trim().toLowerCase();
    return libraryEntries.filter(entry => {
      const display = libraryDisplayEntry(entry);
      if (libraryFilter !== 'all' && display.status !== libraryFilter) return false;
      if (!query) return true;
      return [display.title, display.name, display.category, ...(display.tags || [])].join(' ').toLowerCase().includes(query);
    });
  }

  function libraryLiveUrl(entry) {
    if (entry.status !== 'published') return '';
    return entry.publicUrl || publicationDates.publicUrl({ date: entry.date }, entry.name);
  }

  function markArticleUnpublished(text) {
    const normalized = String(text || '').replace(/\r\n?/g, '\n');
    const match = normalized.match(/^---\n([\s\S]*?)\n---\n?/);
    if (!match) throw new Error('Article frontmatter is missing.');

    let frontmatter = match[1];
    const meta = parseFrontmatter(normalized).meta;
    const firstPublished = publicationDates.firstPublication(meta, meta.published !== false);
    if (firstPublished) frontmatter = publicationDates.setScalar(frontmatter, 'published_at', firstPublished);
    if (/^published:/m.test(frontmatter)) {
      frontmatter = frontmatter.replace(/^published:.*$/m, 'published: false');
    } else {
      frontmatter = `${frontmatter.trimEnd()}\npublished: false`;
    }
    frontmatter = frontmatter.replace(/^publish_at:.*(?:\n|$)/m, '').trimEnd();

    return `---\n${frontmatter}\n---\n${normalized.slice(match[0].length)}`;
  }

  function updateLibraryCacheEntry(path, patch) {
    const cache = loadLibraryCache();
    if (cache[path]) {
      cache[path] = { ...cache[path], ...patch };
      saveLibraryCache(cache);
    }
  }

  function removeLibraryCacheEntry(path) {
    const cache = loadLibraryCache();
    if (cache[path]) {
      delete cache[path];
      saveLibraryCache(cache);
    }
  }

  // Members-only source files are public metadata; the complete article lives
  // in private D1. Hide it there before removing its public listing, so a
  // failed GitHub commit never leaves a readable private article behind.
  async function hideMembersArticleInPrivateStore(text, path) {
    const meta = parseFrontmatter(text).meta;
    if (meta.members_only !== true) return false;
    const fallback = path.split('/').pop().replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.md$/i, '');
    const slug = typeof meta.members_slug === 'string' && meta.members_slug ? meta.members_slug : fallback;
    if (!/^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$/.test(slug))
      throw new Error('The members-only article identifier is invalid.');
    await memberWriterFetch('/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug, status: 'draft' })
    });
    return true;
  }

  async function unpublishLibraryArticle(path) {
    const entry = libraryEntries.find(item => item.path === path);
    if (!entry || entry.status !== 'published') return;
    if (!githubCredential) { connectDialog.showModal(); return; }

    const title = entry.title || entry.name;
    if (!window.confirm(`Unpublish “${title}”?\n\nIt will be removed from the public site after the next deployment, but the article will stay in Writer as a draft.`)) return;

    const apiPath = `/contents/${encodeURIComponent(path).replace(/%2F/g,'/')}`;
    let privateArticleHidden = false;
    try {
      const data = await githubFetch(`${apiPath}?ref=main`);
      const markdown = decodeBase64(data.content);
      privateArticleHidden = await hideMembersArticleInPrivateStore(markdown, path);
      const unpublishedText = markArticleUnpublished(markdown);
      const result = await githubFetch(apiPath, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Unpublish ${entry.name}`,
          content: encodeBase64(unpublishedText),
          sha: data.sha,
          branch: 'main'
        })
      }, true);

      entry.sha = result.content?.sha || data.sha;
      entry.status = 'draft';
      entry.publishAt = '';
      updateLibraryCacheEntry(path, { sha: entry.sha, status: 'draft', publishAt: '' });

      if (currentPath === path) {
        currentSha = entry.sha;
        currentPublished = false;
        fields.publishAt.value = '';
        originalFrontmatter = parseFrontmatter(unpublishedText).frontmatter;
        updateSaveButtonLabel();
        updateLiveLink();
        updateDocumentStatus();
      }

      renderLibrary();
      showToast(privateArticleHidden
        ? 'Unpublished on both sites. Members can no longer read this article.'
        : 'Article unpublished. The public site is redeploying now.', 5000);
      loadLibrary({ hydrate: true });
    } catch (error) {
      showToast(privateArticleHidden
        ? `Private article hidden, but public-site unpublish failed: ${error.message}`
        : `Could not unpublish: ${error.message}`, 8000);
    }
  }

  async function deleteLibraryArticle(path) {
    const entry = libraryEntries.find(item => item.path === path);
    if (!entry) return;
    if (!githubCredential) { connectDialog.showModal(); return; }

    const title = entry.title || entry.name;
    const liveWarning = entry.status === 'published'
      ? '\n\nThis article is currently public. Its page will disappear after the next deployment.'
      : '';
    if (!window.confirm(`Delete “${title}”?\n\nThis removes the article source file from Writer and GitHub. Git history can still recover it, but there is no undo button in Writer.${liveWarning}`)) return;

    const apiPath = `/contents/${encodeURIComponent(path).replace(/%2F/g,'/')}`;
    let privateArticleHidden = false;
    try {
      const data = await githubFetch(`${apiPath}?ref=main`);
      privateArticleHidden = await hideMembersArticleInPrivateStore(decodeBase64(data.content), path);
      await githubFetch(apiPath, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Delete ${entry.name}`,
          sha: data.sha,
          branch: 'main'
        })
      }, true);

      removeLibraryCacheEntry(path);
      libraryEntries = libraryEntries.filter(item => item.path !== path);
      try { localStorage.removeItem(`matlock-writer:${path}`); } catch {}

      if (currentPath === path) {
        resetNewArticle();
        showLibrary();
      }

      renderLibrary();
      showToast(privateArticleHidden
        ? 'Article deleted from Writer and hidden from the members feed.'
        : 'Article deleted from GitHub. The public site is redeploying now.', 5000);
      loadLibrary({ hydrate: true });
    } catch (error) {
      showToast(privateArticleHidden
        ? `Private article hidden, but GitHub deletion failed: ${error.message}`
        : `Could not delete: ${error.message}`, 8000);
    }
  }

  function renderLibrary() {
    const localDraft = readLocalNewDraft();
    const counts = {
      total: libraryEntries.length + (localDraft ? 1 : 0),
      draft: libraryEntries.filter(x => x.status === 'draft').length + (localDraft ? 1 : 0),
      scheduled: libraryEntries.filter(x => x.status === 'scheduled').length,
      published: libraryEntries.filter(x => x.status === 'published').length
    };
    libraryStats.innerHTML = `<span><strong>${counts.total}</strong> total</span><span><strong>${counts.draft}</strong> drafts</span><span><strong>${counts.scheduled}</strong> scheduled</span><span><strong>${counts.published}</strong> published</span>`;

    const entries = filteredLibraryEntries();
    const query = (librarySearch.value || '').trim().toLowerCase();
    const localDraftMatches =
      Boolean(localDraft) &&
      (libraryFilter === 'all' || libraryFilter === 'draft') &&
      (!query || [localDraft.title, localDraft.filename, localDraft.category].filter(Boolean).join(' ').toLowerCase().includes(query));

    const localDraftCard = localDraftMatches ? (() => {
      const title = String(localDraft.title || '').trim() || 'Untitled local draft';
      const savedAt = localDraft.savedAt ? new Date(localDraft.savedAt) : null;
      const edited = savedAt && !Number.isNaN(savedAt.getTime()) ? `Saved locally ${savedAt.toLocaleString([], { dateStyle:'medium', timeStyle:'short' })}` : 'Saved locally in this browser';
      return `<article class="writer-library-card writer-library-card-local" data-library-local-draft>
        <div class="writer-library-thumb"><span>LOCAL</span></div>
        <div class="writer-library-card-body">
          <div class="writer-library-card-meta"><span class="writer-status-badge is-draft">Local draft</span><span>Not yet saved to GitHub</span></div>
          <h3>${escapeHtml(title)}</h3>
          <p>${escapeHtml(edited)}</p>
          <div class="writer-library-card-foot"><span>${escapeHtml(localDraft.filename || 'Browser recovery draft')}</span><div class="writer-library-actions"><button type="button" data-library-resume-local>Resume</button><button type="button" data-library-discard-local>Discard</button></div></div>
        </div>
      </article>`;
    })() : '';

    if (!entries.length && !localDraftCard) {
      libraryList.innerHTML = '<div class="writer-library-empty">No matching articles.</div>';
      return;
    }

    const remoteCards = entries.map(remoteEntry => {
      const entry = libraryDisplayEntry(remoteEntry);
      const image = normalizeImagePath(entry.imagePath);
      const status = entry.status || 'unknown';
      const statusText = status === 'scheduled' ? `Scheduled ${formatDateTime(entry.publishAt)}` : status === 'published' ? 'Published' : status === 'draft' ? 'Draft' : 'Loading';
      const remoteEdited = entry.editedAt ? `Edited ${formatDateTime(entry.editedAt)}` : entry.date ? `Dated ${formatDate(entry.date)}` : '';
      const localEdited = entry.staleRecovery ? 'Local recovery • newer GitHub version exists' : entry.hasLocalChanges && entry.localSavedAt
        ? `Local changes ${new Date(entry.localSavedAt).toLocaleString([], { dateStyle:'medium', timeStyle:'short' })}`
        : entry.hasLocalChanges ? 'Local changes not yet saved to GitHub' : '';
      const edited = localEdited || remoteEdited;
      const live = libraryLiveUrl(remoteEntry);
      return `<article class="writer-library-card${entry.hasLocalChanges ? ' writer-library-card-has-local' : ''}" data-library-path="${escapeHtml(entry.path)}">
        <div class="writer-library-thumb">${image ? `<img src="${escapeHtml(image)}" alt="" loading="lazy">` : '<span>MATLOCK</span>'}</div>
        <div class="writer-library-card-body">
          <div class="writer-library-card-meta"><span class="writer-status-badge is-${status}">${escapeHtml(statusText)}</span>${entry.hasLocalChanges ? '<span class="writer-library-local-changes">Local changes</span>' : ''}${entry.category ? `<span>${escapeHtml(entry.category)}</span>` : ''}</div>
          <h3>${escapeHtml(entry.title || entry.name)}</h3>
          <p>${escapeHtml(entry.description || edited || entry.name)}</p>
          <div class="writer-library-card-foot"><span>${escapeHtml(edited)}</span><div class="writer-library-actions"><button type="button" data-library-edit>${entry.hasLocalChanges ? 'Resume' : 'Edit'}</button><button type="button" data-library-duplicate>Duplicate</button>${status === 'published' ? '<button type="button" data-library-unpublish>Unpublish</button>' : ''}<button type="button" data-library-delete>Delete</button>${live ? `<a href="${escapeHtml(live)}" target="_blank" rel="noopener noreferrer">View live</a>` : ''}</div></div>
        </div>
      </article>`;
    }).join('');

    libraryList.innerHTML = localDraftCard + remoteCards;
  }

  async function loadArticle(path, { force = false, discardLocal = false } = {}) {
    if (writerSaveNavigationBlocked()) return false;
    if (!force && dirty && !window.confirm('Open another article and leave the current unsaved changes?')) return false;
    if (!preserveDraftBeforeNavigation()) return false;
    const navigation = ++writerNavigationEpoch;
    saveWriterPositionNow();
    setSaveState('Loading…');
    try {
      const data = await githubFetch(`/contents/${encodeURIComponent(path).replace(/%2F/g,'/')}?ref=main`);
      const state = stateFromFile(decodeBase64(data.content), path, data.sha);
      if (state.membersOnly) {
        const slug = path.split('/').pop().replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.md$/i,'');
        const privateData = await memberWriterFetch('/' + encodeURIComponent(slug));
        if (!privateData?.post?.body_markdown) throw new Error('The private article could not be loaded.');
        state.body = privateData.post.body_markdown;
      }
      // The user may have typed or selected another article while fetching.
      if (navigation !== writerNavigationEpoch || writerSaveNavigationBlocked() || !preserveDraftBeforeNavigation()) return false;
      if (discardLocal) {
        // Only the explicitly confirmed conflict-reload action discards this key,
        // and only after a successful remote fetch.
        localStorage.removeItem(`matlock-writer:${path}`);
      }
      clearLocalFeaturedPreview();
      applyState(state, { remote: true });
      const restored = !discardLocal && maybeRestoreLocal(`matlock-writer:${path}`, state);
      if (!restored) dirty = false;
      showEditor({ route: 'article', path });
      if ((state.body || '').trim() || state.title) setArticleDetailsOpen(false);
      if (!restored) {
        setSaveState(currentPublished ? 'Published article' : fields.publishAt.value ? 'Scheduled article' : 'Draft article');
      }
      if (!restored) {
        setLocalStatus('Local autosave ready', 'ready');
        showToast('Article loaded.');
      } else {
        const recovered = persistLocalAutosave();
        if (!recovered) setLocalStatus('Local autosave unavailable — download or copy your draft', 'error');
      }
    } catch (error) {
      if (navigation !== writerNavigationEpoch) return false;
      setSaveState('Load failed');
      showToast(`Could not load article: ${error.message}`, 5000);
    }
  }

  async function duplicateArticle(path) {
    if (writerSaveNavigationBlocked()) return false;
    if (dirty && !window.confirm('Duplicate another article and leave the current unsaved changes?')) return false;
    if (!preserveDraftBeforeNavigation()) return false;
    if (readLocalNewDraft()) {
      showToast('A browser-only draft already exists. Resume or discard it before duplicating another article.', 6000);
      return;
    }
    const navigation = ++writerNavigationEpoch;
    try {
      const data = await githubFetch(`/contents/${encodeURIComponent(path).replace(/%2F/g,'/')}?ref=main`);
      const state = stateFromFile(decodeBase64(data.content), path, data.sha);
      if (navigation !== writerNavigationEpoch || writerSaveNavigationBlocked() || !preserveDraftBeforeNavigation()) return false;
      if (readLocalNewDraft()) {
        showToast('A browser-only draft already exists. Resume or discard it before duplicating another article.', 6000);
        return false;
      }
      clearLocalFeaturedPreview();
      state.title = `${state.title} — Copy`;
      state.filename = `${today()}-${slugify(state.title.replace(/— Copy$/, '').trim())}-copy.md`;
      state.publishAt = '';
      state.date = today();
      state.originalFrontmatter = blockMap(state.originalFrontmatter).filter(block => !['date','created_at','published_at','last_modified_at','permalink','slug','publish_at'].includes(block.key)).flatMap(block => block.lines).join('\n');
      state.currentPath = '';
      state.currentSha = '';
      state.currentPublished = false;
      applyState(state, { remote: true });
      currentPath = '';
      currentSha = '';
      currentPublished = false;
      fields.filename.disabled = false;
      filenameTouched = true;
      setArticleDetailsOpen(true);
      showEditor({ route: 'new' });
      dirty = true;
      const recovered = persistLocalAutosave();
      setSaveState(recovered ? 'Duplicated • local draft' : 'Unsaved copy • local recovery unavailable');
      showToast(recovered ? 'Article duplicated into a local draft.' : 'Article duplicated in the editor. Local recovery is unavailable; save or download it.', 6000);
    } catch (error) {
      showToast(`Could not duplicate article: ${error.message}`, 5000);
    }
  }

  async function memberWriterFetch(suffix = '', options = {}) {
    return memberWriterRequest('/posts' + suffix, options);
  }

  async function memberWriterRequest(path, options = {}) {
    const endpoint = 'https://members.mmamatlock.com/api/admin/writer' + path;
    let response;
    try {
      response = await fetch(endpoint, { credentials: 'include', mode: 'cors', cache: 'no-store', ...options });
    } catch {
      throw new Error('Could not contact private publishing. Check members.mmamatlock.com and try again.');
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Private publishing failed. Sign in on members.mmamatlock.com with your owner account.');
    return data;
  }

  function isAllowedPublishUrl(value) {
    const url = String(value || '').trim();
    if (!url) return false;
    if (/^(\/|#|mailto:)/i.test(url)) return true;
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch { return false; }
  }

  function collectPublishChecks() {
    const issues = [];
    const body = bodyEditor.value || '';
    const expandedBody = expandHtmlBlocks(body);
    const title = fields.title.value.trim();
    const description = fields.description.value.trim();
    const filename = fields.filename.value.trim();
    const articleDate = fields.date.value;

    const add = (level, title, detail = '') => issues.push({ level, title, detail });

    if (!title) add('blocker', 'Title is missing', 'Add the article title before publishing.');
    if (!articleDate) add('blocker', 'Creation date is missing', 'Reopen the article to recover its creation date.');
    if (!filename) {
      add('blocker', 'Filename is missing', 'Add a Jekyll post filename before publishing.');
    } else if (!/^\d{4}-\d{2}-\d{2}-.+\.md$/i.test(filename)) {
      add('blocker', 'Filename format is invalid', 'Use YYYY-MM-DD-article-name.md.');
    } else {
      if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(filename)) {
        add('warning', 'Filename looks unusual', 'Lowercase words separated by single hyphens are safest for the public article URL.');
      }
      const slug = filename.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.md$/i, '');
      if (/^(?:article|untitled|draft|test|new-article|copy)(?:-\d+)?$/i.test(slug)) {
        add('warning', 'Filename looks temporary', `The filename is ${filename}. Make sure this is the public URL slug you want.`);
      }
    }

    if (!description) add('warning', 'Description is empty', 'The article can publish, but its listing and social summary will have no description.');
    if (!expandedBody.trim()) add('warning', 'Article body is empty', 'There is no article content below the front matter.');
    if (fields.imagePath.value.trim() && !fields.imageAlt.value.trim()) add('warning', 'Featured image alt text is missing', 'Add a short description of the featured image for accessibility.');
    if (fields.newsFeature?.checked && !fields.newsFeatureUntil?.value) add('blocker', 'News lead needs an end time', 'Choose when this article should stop being the main story on the News page.');
    if (fields.newsFeature?.checked && fields.newsFeatureUntil?.value) {
      const newsFeatureUntil = new Date(fields.newsFeatureUntil.value);
      if (!Number.isNaN(newsFeatureUntil.getTime()) && newsFeatureUntil.getTime() <= Date.now()) {
        add('warning', 'News lead end time has passed', 'The article will save, but it will not take over the News page unless you choose a future end time.');
      }
    }
    if (/!\[\s*\]\([^)]+\)/.test(body)) add('warning', 'Inline image is missing alt text', 'At least one Markdown image uses ![](...) with no description.');
    if (dirty) add('warning', 'Unsaved local changes', currentPath
      ? 'This article has changes that have not yet been saved to GitHub. Publishing will save the current version.'
      : 'This new article has not yet been saved to GitHub. Publishing will save the current version.');

    const tokenMatches = [...body.matchAll(/^\[HTML VISUAL · .*? · #([A-Za-z0-9_-]+)\]\s*$/gm)];
    const seenVisuals = new Set();
    for (const match of tokenMatches) {
      if (!htmlBlocks.has(match[1])) add('blocker', 'Graphic reference is broken', 'A graphic is missing its saved source. Reopen or replace it before publishing.');
      else if (seenVisuals.has(match[1])) add('warning', 'Graphic is referenced twice', 'Edits to this graphic can affect both copies. Insert a separate graphic if they should differ.');
      seenVisuals.add(match[1]);
    }
    for (const block of referencedHtmlBlocks()) {
      const code = String(block.code || '').trim();
      if (!/^<section\b[\s\S]*<\/section>\s*$/i.test(code)) add('blocker', `HTML visual is malformed: ${cleanHtmlLabel(block.label)}`, 'Each visual must be one complete <section>...</section> block.');
      if (/<script\b/i.test(code)) add('blocker', `HTML visual contains a script: ${cleanHtmlLabel(block.label)}`, 'Script tags are not supported in article visuals.');
    }
    if (/^\[HTML VISUAL · .*? · #[A-Za-z0-9_-]+\]\s*$/m.test(expandedBody)) add('blocker', 'An HTML visual would publish as a placeholder', 'One or more compact Writer HTML blocks could not be expanded back into their original code.');

    const badLinks = new Set();
    for (const match of body.matchAll(/!?\[[^\]\n]*\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g)) {
      const url = match[1].trim();
      if (!isAllowedPublishUrl(url)) badLinks.add(url || '(empty URL)');
    }
    for (const line of body.split('\n')) {
      if (/\[[^\]\n]+\]\([^)]*$/.test(line)) badLinks.add('(incomplete Markdown link)');
    }
    for (const match of expandedBody.matchAll(/<a\b[^>]*href=["']([^"']*)["']/gi)) {
      const url = match[1].trim();
      if (!isAllowedPublishUrl(url)) badLinks.add(url || '(empty href)');
    }
    if (badLinks.size) add('blocker', 'Unsafe or malformed link', [...badLinks].slice(0, 3).join(', '));

    return issues;
  }

  function renderPublishChecks(issues) {
    const blockers = issues.filter(item => item.level === 'blocker');
    const warnings = issues.filter(item => item.level === 'warning');
    publishCheckSummary.className = `writer-publish-check-summary ${blockers.length ? 'has-blockers' : 'has-warnings'}`;
    publishCheckSummary.innerHTML = blockers.length
      ? `<strong>${blockers.length} item${blockers.length === 1 ? '' : 's'} must be fixed before publishing.</strong><span>${warnings.length ? `${warnings.length} additional warning${warnings.length === 1 ? '' : 's'} can be reviewed too.` : 'Writer will not publish until the blocking issue is fixed.'}</span>`
      : `<strong>${warnings.length} warning${warnings.length === 1 ? '' : 's'} found.</strong><span>Nothing here blocks publication; review the items or publish anyway.</span>`;
    publishCheckList.innerHTML = issues.map(item => `<div class="writer-publish-check-item is-${item.level}"><span class="writer-publish-check-icon" aria-hidden="true">${item.level === 'blocker' ? '!' : 'i'}</span><div><strong>${escapeHtml(item.title)}</strong>${item.detail ? `<p>${escapeHtml(item.detail)}</p>` : ''}</div></div>`).join('');
    publishCheckProceed.hidden = blockers.length > 0;
    publishCheckProceed.disabled = blockers.length > 0;
    publishCheckDialog.showModal();
  }

  function requestPublishWithChecks() {
    const issues = collectPublishChecks();
    if (!issues.length) { saveArticle('publish'); return; }
    renderPublishChecks(issues);
  }

  function validateForSave(mode) {
    if (imageUploadInFlight) throw new Error('Wait for the cover image upload to finish.');
    if (selectedImageFile) throw new Error('Upload the selected cover image before saving.');
    if (!fields.title.value.trim()) throw new Error('Add a title first.');
    if (!fields.date.value) throw new Error('The creation date is missing. Reopen the article.');
    if (!fields.filename.value.trim()) throw new Error('Add a filename.');
    if (!/^\d{4}-\d{2}-\d{2}-.+\.md$/i.test(fields.filename.value.trim())) throw new Error('Filename must look like YYYY-MM-DD-article-name.md.');
    const beforeWasMembersOnly = /^members_only:\s*true\s*$/m.test(originalFrontmatter);
    if (currentPath && beforeWasMembersOnly !== Boolean(fields.membersOnly?.checked))
      throw new Error('Changing the visibility of an existing article requires a migration. Create a new members-only article instead to keep its contents out of public Git history.');
    if (fields.membersOnly?.checked && mode === 'schedule')
      throw new Error('Scheduled members-only publishing is not enabled yet. Use Save draft or Publish.');
    if (fields.newsFeature?.checked) {
      const newsFeatureUntil = new Date(fields.newsFeatureUntil?.value || '');
      if (!fields.newsFeatureUntil?.value || Number.isNaN(newsFeatureUntil.getTime())) throw new Error('Choose a valid News lead end time first.');
    }
    if (mode === 'schedule') {
      const when = new Date(fields.publishAt.value);
      if (!fields.publishAt.value || Number.isNaN(when.getTime())) throw new Error('Choose a valid publication date and time first.');
      if (when.getTime() <= Date.now() + 60 * 1000) throw new Error('Scheduled publication must be in the future.');
    }
  }

  function updateSaveButtonLabel() {
    saveDraftButton.textContent = currentPublished ? 'Save changes' : 'Save draft';
  }

  function updateDocumentStatus() {
    if (!editorView || editorView.hidden) return;
    const publishedField = app.querySelector('[data-publication-date]');
    const firstPublished = originalPublicationDate();
    if (publishedField) publishedField.value = firstPublished ? (firstPublished.length === 10 ? formatDate(firstPublished) : formatDateTime(firstPublished)) : fields.publishAt.value ? `Scheduled ${formatDateTime(localInputToIso(fields.publishAt.value))}` : 'Set on first publish';
    if (currentPublished) setDocumentStatus('Published');
    else if (fields.publishAt.value) setDocumentStatus(`Scheduled ${formatDateTime(localInputToIso(fields.publishAt.value))}`);
    else if (currentPath) setDocumentStatus('Draft');
    else setDocumentStatus('New article');
  }

  async function checkRemoteConflict(mode, { automatic = false } = {}) {
  if (!currentPath || !currentSha) return false;
  try {
    const remote = await githubFetch(`/contents/${encodeURIComponent(currentPath).replace(/%2F/g,'/')}?ref=main`);
    if (remote.sha && remote.sha !== currentSha) {
      persistLocalAutosave();
      if (automatic) {
        // Never interrupt typing with a conflict dialog during a background save.
        setSaveState('Auto-save paused • a newer GitHub version exists');
      } else {
        pendingConflictMode = mode;
        pendingRemoteSha = remote.sha;
        conflictDialog.showModal();
      }
      return true;
    }
  } catch (error) {
    if (error.status !== 404) throw error;
  }
  return false;
}

async function saveArticle(mode = 'save', { skipConflict = false, automatic = false } = {}) {
  // Background saves only update unpublished GitHub drafts. Updating a published
  // article here would silently deploy changes that have not been approved.
  if (automatic && (mode !== 'save' || !dirty || currentPublished || editorView.hidden ||
    !githubCredential || saveInFlight || imageUploadInFlight || videoUploadInFlight)) return;
  if (saveInFlight) { if (!automatic) showToast('A save is already in progress.'); return; }
  try { validateForSave(mode); } catch (error) { if (!automatic) showToast(error.message); return; }
  if (!githubCredential) { if (!automatic) connectDialog.showModal(); return; }

  const desiredPublished = mode === 'publish' ? true : mode === 'schedule' ? false : currentPublished;
  const filename = fields.filename.value.trim();
  const wasNewArticle = !currentPath;
  const path = currentPath || `_posts/${filename}`;
  const autosaveKeyBeforeSave = localKey();
  const button = mode === 'publish' ? publishButton : mode === 'schedule' ? scheduleButton : saveDraftButton;
  const oldLabel = button.textContent;
  const clearSchedule = mode === 'publish';
  // Capture once for the entire save, including the post-request dirty check.
  const savedAt = new Date().toISOString();
  const saveOptions = { clearSchedule, firstPublishAt: mode === 'publish' && !currentPublished ? savedAt : '', modifiedAt: savedAt };
  // Save a single revision; editing remains live while the request is pending.
  const savedMarkdown = publicMarkdownForSave(desiredPublished, saveOptions);
  const privateBody = fields.membersOnly?.checked
    ? expandHtmlBlocks(normalizeMarkdownDividers(bodyEditor.value).replace(/^\s+/, '')) : '';
  const privateBodySnapshot = bodyEditor.value;
  const savedFrontmatter = buildFrontmatter(desiredPublished, saveOptions);
  const savedSchedule = fields.publishAt.value;

  // Publishing an unchanged already-live article should not create an empty commit.
  // Empty commits restart GitHub Pages and can make the Writer say Published while
  // the public site is still waiting on a newer deployment.
  if (mode === 'publish' && currentPath && currentPublished && !dirty && !fields.publishAt.value) {
    const stamp = new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
    setSaveState(`Published • ${stamp}`);
    setLocalStatus(`Saved to GitHub · ${stamp}`, 'github');
    updateDocumentStatus();
    updateLiveLink();
    showToast('Already published. No changes to publish.');
    window.dispatchEvent(new CustomEvent('matlock-writer:published', { detail: { path: currentPath, sha: currentSha } }));
    return;
  }

  saveInFlight = true;
  fields.filename.disabled = true;
  setPublishingControls(false);
  button.textContent = automatic ? 'Auto-saving…' : mode === 'publish' ? 'Publishing…' : mode === 'schedule' ? 'Scheduling…' : 'Saving…';
  setSaveState(button.textContent);

  try {
    if (!skipConflict && await checkRemoteConflict(mode, { automatic })) return;

    if (!currentPath && !skipConflict) {
      try {
        await githubFetch(`/contents/${encodeURIComponent(path).replace(/%2F/g,'/')}?ref=main`);
        if (automatic) setSaveState('Auto-save paused • filename already exists');
        else showToast('That filename already exists. Change the filename before saving.', 6000);
        return;
      } catch (error) {
        if (error.status !== 404) throw new Error(`Could not verify the filename: ${error.message}`);
      }
    }

    if (fields.membersOnly?.checked) {
      const slug = membersArticleSlug();
      if (!/^[a-z0-9](?:[a-z0-9-]{1,78})[a-z0-9]$/.test(slug))
        throw new Error('Members-only filenames must use a lowercase slug with hyphens (3–80 characters).');
      if (!privateBody.trim()) throw new Error('Write private article text before saving.');
      if (privateBody.length > 100000) throw new Error('The private article exceeds the 100,000-character storage limit.');
      await memberWriterFetch('', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, title: fields.title.value.trim(),
          body_markdown: privateBody,
          image_path: fields.imagePath.value.trim(),
          image_alt: fields.imageAlt.value.trim(),
          image_position: fields.imagePosition.value.trim(),
          status: desiredPublished ? 'published' : 'draft' })
      });
    }

    const payload = {
      message: `${mode === 'publish' ? 'Publish' : mode === 'schedule' ? 'Schedule' : 'Update'} ${filename}`,
      content: encodeBase64(savedMarkdown),
      branch: 'main'
    };
    if (currentSha) payload.sha = currentSha;
    const result = await githubFetch(`/contents/${encodeURIComponent(path).replace(/%2F/g,'/')}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    }, true);

    const newerEdits = publicMarkdownForSave(desiredPublished, saveOptions) !== savedMarkdown
      || fields.publishAt.value !== savedSchedule || (fields.membersOnly?.checked && bodyEditor.value !== privateBodySnapshot);
    currentPath = path;
    currentSha = result.content?.sha || currentSha;
    currentPublished = desiredPublished;
    if (clearSchedule && fields.publishAt.value === savedSchedule) fields.publishAt.value = '';
    originalFrontmatter = savedFrontmatter;
    fields.filename.value = filename;
    updatePreview();
    fields.filename.disabled = true;
    filenameTouched = true;
    dirty = newerEdits;
    window.clearTimeout(autosaveTimer);
    // Persist newer edits under the committed path/SHA before removing the old key.
    const recoveryWritten = newerEdits ? persistLocalAutosave() : false;
    try {
      if (!newerEdits) localStorage.removeItem(localKey());
      if ((!newerEdits || recoveryWritten) && autosaveKeyBeforeSave !== localKey()) localStorage.removeItem(autosaveKeyBeforeSave);
    } catch {}
    updateUrlPath();
    updateSaveButtonLabel();
    updateLiveLink();
    updateDocumentStatus();
    const stamp = new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
    setSaveState(newerEdits ? 'Unsaved changes • earlier revision saved' : automatic ? `Auto-saved • ${stamp}` : mode === 'publish' ? `Saved to GitHub • ${stamp}` : mode === 'schedule' ? `Scheduled • ${stamp}` : `Saved • ${stamp}`);
    if (!newerEdits) setLocalStatus(`Saved to GitHub · ${stamp}`, 'github');
    if (!automatic) showToast(newerEdits ? 'Earlier revision saved. Your newer edits still need saving.' : mode === 'publish'
      ? (fields.membersOnly?.checked ? 'Private article saved. The locked listing will appear after the site deploys.' : 'Saved to GitHub. The public article will appear after GitHub Pages deploys successfully.')
      : mode === 'schedule'
        ? `Scheduled for ${formatDateTime(localInputToIso(savedSchedule))}. GitHub checks due posts about every 15 minutes.`
        : 'Saved to GitHub.');
    if (mode === 'publish') {
      window.dispatchEvent(new CustomEvent('matlock-writer:published', { detail: { path: currentPath, sha: currentSha } }));
    }
    // Avoid fetching the entire library on every one-minute background save.
    if (!automatic || wasNewArticle) loadLibrary({ hydrate: true });
  } catch (error) {
    dirty = true;
    const locallySaved = persistLocalAutosave();
    setSaveState(locallySaved
      ? (automatic ? 'Auto-save failed • local copy safe' : 'Save failed • local copy safe')
      : 'Save failed • download or copy your draft');
    if (!automatic) showToast(`Save failed: ${error.message}`, 6000);
  } finally {
    saveInFlight = false;
    fields.filename.disabled = Boolean(currentPath);
    setPublishingControls(Boolean(githubCredential));
    if (button.textContent.endsWith('…')) button.textContent = oldLabel;
    updateSaveButtonLabel();
  }
}

  function liveUrl() {
    if (!currentPath || !currentPublished) return '';
    const meta = parseFrontmatter(`---\n${originalFrontmatter}\n---\n`).meta;
    return publicationDates.publicUrl(meta, currentPath);
  }

  function updateLiveLink() {
    const link = app.querySelector('[data-live-link]');
    const url = liveUrl();
    link.hidden = !url;
    if (url) link.href = url;
  }

  function updateUrlPath() {
    if (!currentPath) return;
    setWriterRoute('article', { path: currentPath, replace: true });
  }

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
  function insertAtCursor(before, after = '', placeholder = '') {
  const start = bodyEditor.selectionStart;
  const end = bodyEditor.selectionEnd;
  const hasSelection = end > start;
  const selected = bodyEditor.value.slice(start, end) || placeholder;
  const inserted = `${before}${selected}${after}`;
  bodyEditor.setRangeText(inserted, start, end, 'end');
  bodyEditor.focus();
  if (!hasSelection && placeholder) {
    bodyEditor.setSelectionRange(start + before.length, start + before.length + placeholder.length);
  } else {
    const cursor = start + inserted.length;
    bodyEditor.setSelectionRange(cursor, cursor);
  }
  scheduleAutosave();
  updatePreview();
}

function insertQuoteBlock() {
  const start = bodyEditor.selectionStart;
  const end = bodyEditor.selectionEnd;
  if (end <= start) return insertAtCursor('> ', '', 'Quote');

  const selected = bodyEditor.value.slice(start, end).replace(/\r\n?/g, '\n');
  const lines = selected.split('\n');
  const meaningful = lines.filter(line => line.trim());
  const alreadyQuoted = meaningful.length > 0 && meaningful.every(line => /^\s*>\s?/.test(line));
  const transformed = lines.map(line => {
    if (alreadyQuoted) return line.replace(/^(\s*)>\s?/, '$1');
    if (!line.trim()) return '>';
    return `> ${line}`;
  }).join('\n');

  bodyEditor.setRangeText(transformed, start, end, 'select');
  bodyEditor.focus();
  scheduleAutosave();
  updatePreview();
}

function insertBlock(text, { preserveScroll = false } = {}) {
  let start = bodyEditor.selectionStart;
  let end = bodyEditor.selectionEnd;
  // Rich-block insertion must not destroy a selected or partially selected
  // visual token. Explicit graphic editing/deletion owns that operation.
  const touched = htmlVisualTokenRefs(bodyEditor.value).filter(ref =>
    start <= ref.index + ref.token.length && end >= ref.index);
  if (touched.length) {
    const last = touched[touched.length - 1];
    const after = last.index + last.token.length;
    const nextLine = bodyEditor.value.indexOf('\n', after);
    start = end = nextLine === -1 ? after : nextLine + 1;
  }
  const editorScrollTop = bodyEditor.scrollTop;
  const editorScrollLeft = bodyEditor.scrollLeft;
  const before = bodyEditor.value.slice(0, start);
  const after = bodyEditor.value.slice(end);
  const prefix = !before ? '' : before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  const suffix = !after ? '\n\n' : after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n';
  const inserted = `${prefix}${String(text).trim()}${suffix}`;
  bodyEditor.setRangeText(inserted, start, end, 'end');
  bodyEditor.focus({ preventScroll: preserveScroll });
  const cursor = start + inserted.length;
  bodyEditor.setSelectionRange(cursor, cursor);
  if (preserveScroll) {
    bodyEditor.scrollTop = editorScrollTop;
    bodyEditor.scrollLeft = editorScrollLeft;
    requestAnimationFrame(() => {
      bodyEditor.scrollTop = editorScrollTop;
      bodyEditor.scrollLeft = editorScrollLeft;
    });
  }
  scheduleAutosave();
  updatePreview();
}

  function youtubeId(value) {
    try {
      const u = new URL(value);
      if (u.hostname === 'youtu.be') return u.pathname.split('/').filter(Boolean)[0] || '';
      if (u.searchParams.get('v')) return u.searchParams.get('v');
      const match = u.pathname.match(/\/(?:embed|shorts)\/([^/?]+)/);
      return match ? match[1] : '';
    } catch { return /^[A-Za-z0-9_-]{6,}$/.test(value) ? value : ''; }
  }

  function xStatusUrl(value) {
    try {
      const u = new URL(value);
      const host = u.hostname.toLowerCase();
      const allowedHosts = ['x.com','www.x.com','twitter.com','www.twitter.com','mobile.twitter.com'];
      if (!allowedHosts.includes(host)) return '';
      const match = u.pathname.match(/^\/(.+?)\/status\/(\d+)/i);
      if (!match) return '';
      return `https://x.com/${match[1]}/status/${match[2]}`;
    } catch {
      return '';
    }
  }

  function loadPreviewXWidgets(container) {
    const render = () => {
      if (container.isConnected && window.twttr?.widgets) window.twttr.widgets.load(container);
    };
    if (window.twttr?.widgets) {
      render();
      return;
    }
    let script = document.querySelector('script[src="https://platform.x.com/widgets.js"]');
    if (!script) {
      script = document.createElement('script');
      script.src = 'https://platform.x.com/widgets.js';
      script.async = true;
      script.charset = 'utf-8';
      document.body.appendChild(script);
    }
    script.addEventListener('load', render, { once: true });
  }

  function hydratePreviewXEmbeds() {
    if (!previewContent) return;
    const added = [];
    [...previewContent.querySelectorAll('a')].forEach(link => {
      if (link.textContent.trim().toUpperCase() !== 'EMBED X') return;
      const cleanUrl = xStatusUrl(link.href);
      if (!cleanUrl) return;

      const wrapper = document.createElement('div');
      wrapper.className = 'writer-x-embed';
      wrapper.dataset.writerXUrl = cleanUrl;

      const blockquote = document.createElement('blockquote');
      blockquote.className = 'twitter-tweet';
      blockquote.dataset.dnt = 'true';
      blockquote.dataset.theme = 'dark';

      const xLink = document.createElement('a');
      xLink.href = cleanUrl;
      xLink.textContent = 'View post on X';
      blockquote.appendChild(xLink);
      wrapper.appendChild(blockquote);

      const paragraph = link.closest('p');
      if (paragraph && paragraph.textContent.trim().toUpperCase() === 'EMBED X') paragraph.replaceWith(wrapper);
      else link.replaceWith(wrapper);
      added.push(wrapper);
    });
    added.forEach(loadPreviewXWidgets);
  }

  function handleSimpleInsert(type) {
    if (type === 'h2') return insertAtCursor('## ', '', 'Section heading');
    if (type === 'bold') return insertAtCursor('**', '**', 'bold text');
    if (type === 'italic') return insertAtCursor('*', '*', 'italic text');
    if (type === 'quote') return insertQuoteBlock();
    if (type === 'divider') return insertBlock('---');
  }

  let editingStructuredBlockId = '';

  const taleDefaultRowLabels = [
    'Record','Age','Height','Arm Reach','UFC Record','Record Outside UFC',
    'Total Finishes','TKO / KO','Submission','Unanimous Decision','Split Decision'
  ];

  const statsDefaultRowLabels = [
    'Significant Strikes / Minute',
    'Sig. Strikes Absorbed / Minute',
    'Striking Accuracy',
    'Striking Defense',
    'Takedowns / 15 Minutes',
    'Takedown Accuracy',
    'Takedown Defense',
    'Submission Attempts / 15'
  ];

  const taleDefaultRows = taleDefaultRowLabels.map(label => label + ' |  | ').join('\n');

  function structuredMeta(code) {
    const source = String(code || '');
    const type = source.match(/data-writer-block="(stats|tale|pick)"/)?.[1] || '';
    const raw = source.match(/data-writer-config="([^"]+)"/)?.[1] || '';
    if (!type || !raw) return null;
    try { return { type, config: JSON.parse(decodeURIComponent(raw)) }; }
    catch { return null; }
  }

  function encodedStructuredConfig(config) {
    return encodeURIComponent(JSON.stringify(config || {}));
  }

  function normalizeTalePortrait(fighter = {}) {
    const portrait = fighter?.portrait && typeof fighter.portrait === 'object' ? fighter.portrait : {};
    const clamp=(value,min,max,fallback)=>{
      const number=Number(value);
      return Math.max(min,Math.min(max,Number.isFinite(number)?number:fallback));
    };
    return {
      x:clamp(portrait.x ?? fighter.x,0,100,50),
      y:clamp(portrait.y ?? fighter.y,0,100,50),
      zoom:clamp(portrait.zoom ?? fighter.zoom,100,250,100)
    };
  }

  function normalizeTaleConfig(config = {}) {
    const normalized={...config,version:Math.max(6,Number(config.version)||0)};
    normalized.a={...(config.a||{}),portrait:normalizeTalePortrait(config.a||{})};
    normalized.b={...(config.b||{}),portrait:normalizeTalePortrait(config.b||{})};
    for(const fighter of [normalized.a,normalized.b]){
      delete fighter.x;
      delete fighter.y;
      delete fighter.zoom;
    }
    return normalized;
  }

  function updateTalePortraitConfig(blockId, side, crop) {
    if(!['a','b'].includes(side)) return null;
    const block=htmlBlocks.get(blockId);
    const meta=structuredMeta(block?.code);
    if(!block||meta?.type!=='tale') return null;
    const config=normalizeTaleConfig(meta.config);
    config[side].portrait=normalizeTalePortrait({portrait:crop});
    block.code=buildTaleVisual(config);
    htmlBlocks.set(blockId,block);
    scheduleAutosave();
    return {config,portrait:config[side].portrait};
  }

  function pipeRows(text, width = 3) {
    return String(text || '').split('\n').map(line => line.trim()).filter(Boolean).map(line => {
      const cells = line.split('|').map(cell => cell.trim());
      while (cells.length < width) cells.push('');
      return cells.slice(0, width);
    });
  }

  function normalizeComparisonRows(value, fallbackLabels = []) {
    if (Array.isArray(value)) {
      const rows = value.map(row => {
        if (Array.isArray(row)) return { label: row[0] || '', a: row[1] || '', b: row[2] || '' };
        return {
          label: String(row?.label ?? row?.stat ?? ''),
          a: String(row?.a ?? row?.left ?? row?.value ?? ''),
          b: String(row?.b ?? row?.right ?? row?.fighter ?? '')
        };
      }).filter(row => row.label || row.a || row.b);
      if (rows.length) return rows;
    }
    const legacy = pipeRows(value, 3).map(row => ({ label: row[0], a: row[1], b: row[2] }));
    if (legacy.length) return legacy;
    return fallbackLabels.map(label => ({ label, a: '', b: '' }));
  }

  function recentPromotion(fight) {
    const explicit=String(fight?.promotion || '').trim();
    if(explicit) return explicit;
    const event=String(fight?.event || fight?.eventName || '').trim();
    const numbered=event.match(/^UFC\s+(\d+)\b/i);
    if(numbered) return 'UFC ' + numbered[1];
    if(/^UFC\s+Fight\s+Night/i.test(event)) return 'UFC Fight Night';
    const broadcast=event.match(/^UFC\s+on\s+(?:ESPN|ABC|FOX)\s*\d*/i);
    if(broadcast) return broadcast[0].trim();
    if(/^Dana White(?:'|’)?s Contender Series|^DWCS\b/i.test(event)) return 'DWCS';
    if(/^Road to UFC/i.test(event)) return 'Road to UFC';
    const regional=event.match(/^(?:LFA|OKTAGON|Cage Warriors|Fury FC|Fight Club Rush|BFL|MCC|RIZIN)\s*\d*/i);
    if(regional) return regional[0].trim();
    return event ? event.split(':')[0].trim() : '';
  }

  function recentDisplayDetail(row) {
    const raw=String(row?.detail||'').trim();
    const datePattern=/\b[A-Z][a-z]{2} \d{1,2},? \d{4}$/;
    const sections=raw.split(/\s+·\s+/);
    const date=sections.length>1 && datePattern.test(sections.at(-1)) ? sections.pop() : '';
    const method=sections.join(' · ');
    const promotion=String(row?.promotion||'').trim();
    const round=String(row?.round||'').trim().replace(/^R\s*/i,'');
    const showRound=/^[1-5]$/.test(round) && !/\bdecision\b/i.test(method) && !/\bR\s*[1-5]\b/i.test(method);
    return [promotion,method,showRound?'R'+round:'',date].filter(Boolean).join(' · ');
  }

  function normalizeRecentRows(value) {
    if (Array.isArray(value)) {
      return value.map(row => ({
        result: String(row?.result || '').toUpperCase(),
        opponent: String(row?.opponent || ''),
        detail: String(row?.detail || ''),
        promotion: String(row?.promotion || ''),
        round: String(row?.round || '')
      })).filter(row => row.result || row.opponent || row.detail);
    }
    return pipeRows(value, 5).map(row => ({ result:String(row[0]||'').toUpperCase(), opponent:row[1]||'', detail:row[2]||'', promotion:row[3]||'', round:row[4]||'' }));
  }

  function comparisonRowElement(row = {}) {
    const item=document.createElement('div');
    item.className='writer-comparison-row';
    item.innerHTML='<input type="text" data-structured-label aria-label="Row label">'+
      '<input type="text" data-structured-a aria-label="Fighter A value">'+
      '<input type="text" data-structured-b aria-label="Fighter B value">'+
      '<div class="writer-row-actions">'+
      '<button type="button" data-structured-action="up" title="Move row up" aria-label="Move row up">↑</button>'+
      '<button type="button" data-structured-action="down" title="Move row down" aria-label="Move row down">↓</button>'+
      '<button type="button" data-structured-action="remove" title="Remove row" aria-label="Remove row">×</button></div>';
    item.querySelector('[data-structured-label]').value=row.label||'';
    item.querySelector('[data-structured-a]').value=row.a||'';
    item.querySelector('[data-structured-b]').value=row.b||'';
    return item;
  }

  function renderComparisonRows(container, value, fallbackLabels = []) {
    if (!container) return;
    const rows=normalizeComparisonRows(value,fallbackLabels);
    container.replaceChildren(...rows.map(comparisonRowElement));
  }

  function appendComparisonRow(container, row = {}) {
    if (!container) return;
    const item=comparisonRowElement(row);
    container.append(item);
    item.querySelector('[data-structured-label]')?.focus();
  }

  function collectComparisonRows(container) {
    if (!container) return [];
    return [...container.querySelectorAll('.writer-comparison-row')].map(item=>({
      label:item.querySelector('[data-structured-label]')?.value.trim()||'',
      a:item.querySelector('[data-structured-a]')?.value.trim()||'',
      b:item.querySelector('[data-structured-b]')?.value.trim()||''
    })).filter(row=>row.label||row.a||row.b);
  }

  // Preserve metadata attached to untouched rows even when another part of
  // the Tale is edited. Tie the snapshot to the row DOM, not its list index,
  // so moving and deleting rows cannot attach data to the wrong opponent.
  const recentRowSources = new WeakMap();

  function recentRowElement(row = {}, original = row) {
    const item=document.createElement('div');
    item.className='writer-recent-row';
    item.innerHTML='<select data-recent-result aria-label="Result"><option value="">—</option><option value="W">W</option><option value="L">L</option><option value="D">D</option><option value="NC">NC</option></select>'+
      '<input type="text" data-recent-opponent placeholder="Opponent" aria-label="Opponent">'+
      '<input type="text" data-recent-detail placeholder="Submission · Jun 14, 2025" aria-label="Fight method and date">'+
      '<input type="text" data-recent-promotion placeholder="UFC / LFA / OKTAGON" aria-label="Promotion or event">'+
      '<input type="text" data-recent-round placeholder="R2" aria-label="Finish round (if applicable)">'+
      '<div class="writer-row-actions">'+
      '<button type="button" data-structured-action="up" title="Move fight up" aria-label="Move fight up">↑</button>'+
      '<button type="button" data-structured-action="down" title="Move fight down" aria-label="Move fight down">↓</button>'+
      '<button type="button" data-structured-action="remove" title="Remove fight" aria-label="Remove fight">×</button></div>';
    item.querySelector('[data-recent-result]').value=row.result||'';
    item.querySelector('[data-recent-opponent]').value=row.opponent||'';
    item.querySelector('[data-recent-detail]').value=row.detail||'';
    item.querySelector('[data-recent-promotion]').value=row.promotion||'';
    item.querySelector('[data-recent-round]').value=row.round ? 'R'+String(row.round).replace(/^R\s*/i,'') : '';
    recentRowSources.set(item, { original: {...original}, baseline: readRecentRow(item) });
    return item;
  }

  function renderRecentRows(container, value) {
    if(!container) return;
    const elements = Array.isArray(value)
      ? value.flatMap(original => {
          const row = normalizeRecentRows([original])[0];
          return row ? [recentRowElement(row, original)] : [];
        })
      : normalizeRecentRows(value).map(row => recentRowElement(row));
    container.replaceChildren(...elements);
  }

  function appendRecentRow(container, row = {}) {
    if(!container) return;
    const item=recentRowElement(row);
    container.append(item);
    item.querySelector('[data-recent-result]')?.focus();
  }

  function readRecentRow(item) {
    return {
      result:item.querySelector('[data-recent-result]')?.value||'',
      opponent:item.querySelector('[data-recent-opponent]')?.value.trim()||'',
      detail:item.querySelector('[data-recent-detail]')?.value.trim()||'',
      promotion:item.querySelector('[data-recent-promotion]')?.value.trim()||'',
      round:(item.querySelector('[data-recent-round]')?.value.trim()||'').replace(/^R\s*/i,'')
    };
  }

  function collectRecentRows(container) {
    if(!container) return [];
    return [...container.querySelectorAll('.writer-recent-row')].flatMap(item => {
      const edited = readRecentRow(item);
      if (!edited.result && !edited.opponent && !edited.detail) return [];
      const saved = recentRowSources.get(item);
      // Do not silently carry old fight time or other hidden metadata onto
      // a materially edited fight. Untouched rows retain their exact payload.
      return [saved && Object.keys(edited).every(key => edited[key] === saved.baseline[key])
        ? {...saved.original} : edited];
    });
  }

  function applyStructuredRowAction(button) {
    const action=button?.dataset?.structuredAction;
    const row=button?.closest('.writer-comparison-row, .writer-recent-row');
    if(!action||!row) return;
    if(action==='remove'){row.remove();return;}
    if(action==='up'&&row.previousElementSibling){row.parentElement.insertBefore(row,row.previousElementSibling);return;}
    if(action==='down'&&row.nextElementSibling){row.parentElement.insertBefore(row.nextElementSibling,row);}
  }

  function refreshStatsNameHeaders(dialog) {
    if(!dialog) return;
    ['a','b'].forEach(side=>{
      const value=dialog.querySelector('[data-stats-fighter="'+side+'"]')?.value.trim();
      const header=dialog.querySelector('[data-stats-name-header="'+side+'"]');
      if(header) header.textContent=value||(side==='a'?'Fighter A':'Fighter B');
    });
  }

  function refreshTaleNameHeaders(dialog) {
    if(!dialog) return;
    ['a','b'].forEach(side=>{
      const input=dialog.querySelector(side==='a'?'[data-tale-a]':'[data-tale-b]');
      const header=dialog.querySelector('[data-tale-name-header="'+side+'"]');
      if(header) header.textContent=input?.value.trim()||(side==='a'?'Fighter A':'Fighter B');
    });
  }


  function collectWriterMatchups(markdown, typeForId = () => '') {
    const text = String(markdown || '');
    const fights = [];
    let active = null;
    let offset = 0;
    let fence = null;
    for (const raw of text.split('\n')) {
      const line = raw.replace(/\r$/, '');
      const start = offset;
      const after = start + line.length;
      offset += raw.length + 1;
      const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
      if (fence) {
        if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = null;
        continue;
      }
      if (marker) { fence = marker[1]; continue; }
      const heading = line.match(/^ {0,3}(#{1,2})[ \t]+(.+?)\s*$/);
      if (heading) {
        if (active) active.end = start;
        active = null;
        const title = cleanManagedMatchupHeading(heading[2]);
        const names = heading[1] === '##' && title.match(/^(.+?)\s+(?:vs\.?|versus)\s+(.+)$/i);
        if (names) {
          active = { title, a: names[1].trim(), b: names[2].trim(), start, headingEnd: after, end: text.length, blocks: [] };
          fights.push(active);
        }
        continue;
      }
      const token = active && htmlTokenMatch(line);
      if (token) active.blocks.push({ id: token[1], type: typeForId(token[1]), start, end: after });
    }
    return fights;
  }

  function writerMatchupInsertionPoint(markdown, fight, type) {
    if (type === 'tale') return fight.headingEnd;
    if (type === 'stats') {
      const tale = fight.blocks.filter(block => block.type === 'tale').at(-1);
      return tale ? tale.end : fight.headingEnd;
    }
    // Keep an existing section divider outside the inserted pick.
    const section = String(markdown).slice(fight.headingEnd, fight.end).trimEnd();
    const divider = section.match(/(?:^|\n)[ \t]*(?:-{3,}|\*{3,}|_{3,})[ \t]*$/);
    return fight.headingEnd + (divider ? divider.index : section.length);
  }

  function nearestMatchupNames() {
    const cursor = bodyEditor.selectionStart;
    const fight = collectWriterMatchups(bodyEditor.value).find(item => cursor >= item.start && (cursor < item.end || (cursor === item.end && item.end === bodyEditor.value.length)));
    return fight ? { a: fight.a, b: fight.b } : null;
  }

  function applyNearestMatchup(dialog,type) {
    const matchup=nearestMatchupNames();
    if(!matchup||!dialog) return;
    if(type==='stats'){
      const a=dialog.querySelector('[data-stats-fighter="a"]');
      const b=dialog.querySelector('[data-stats-fighter="b"]');
      if(a&&!a.value) a.value=matchup.a;
      if(b&&!b.value) b.value=matchup.b;
      refreshStatsNameHeaders(dialog);
      return;
    }
    if(type==='tale'){
      const a=dialog.querySelector('[data-tale-a]');
      const b=dialog.querySelector('[data-tale-b]');
      if(a&&!a.value) a.value=matchup.a;
      if(b&&!b.value) b.value=matchup.b;
      refreshTaleNameHeaders(dialog);
    }
  }

  let writerFighterDirectoryPromise = null;
  const writerFighterLiveCache = new Map();
  const writerFighterSelections = new WeakMap();
  const writerMemberIds = new Map();
  try {
    const source = JSON.parse(app.querySelector('[data-writer-member-fighters]')?.textContent || '[]');
    for (const [writerId, memberId] of source) {
      if (!/^[a-z0-9-]+$/.test(writerId) || !/^master-FTR-\d{4,8}$/.test(memberId)) continue;
      if (!writerMemberIds.has(writerId)) writerMemberIds.set(writerId,memberId);
      else if (writerMemberIds.get(writerId) !== memberId) writerMemberIds.set(writerId,null);
    }
  } catch {
    writerMemberIds.clear();
  }

  function normalizeFighterLookup(value) {
    return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  async function loadWriterFighterDirectory() {
    if (writerFighterDirectoryPromise) return writerFighterDirectoryPromise;

    const fetchJson = async url => {
      const response = await fetch(url, { cache:'no-store' });
      if (!response.ok) throw new Error('Could not load ' + url);
      return response.json();
    };

    writerFighterDirectoryPromise = (async () => {
      let data;
      let compact = true;
      try {
        data = await fetchJson('/assets/data/writer-fighters.json?writer-fighters=' + Date.now());
      } catch {
        compact = false;
        data = await fetchJson('/assets/data/matchmaker/current.json?writer-fighters=1');
      }

      const nameCounts = new Map();
      for (const f of data.fighters || []) {
        const name = normalizeFighterLookup(f.name);
        nameCounts.set(name, (nameCounts.get(name) || 0) + 1);
      }
      return {
        generatedAt: data.generatedAt || '',
        builtAt: data.builtAt || data.generatedAt || '',
        mirrorThrough: data.mirrorThrough || '',
        fighters: (Array.isArray(data.fighters) ? data.fighters : []).map(fighter => ({
          id: fighter.id || '',
          athleteSlug: fighter.athleteSlug || '',
          name: fighter.name || '',
          nickname: fighter.nickname || '',
          ambiguousName: fighter.ambiguousName === true || nameCounts.get(normalizeFighterLookup(fighter.name)) > 1,
          division: fighter.division || '',
          record: fighter.record || '',
          ufcRecord: fighter.ufcRecord || '',
          recordOutsideUfc: fighter.recordOutsideUfc || '',
          rank: fighter.rank ?? null,
          image: fighter.image || '',
          checkedAt: fighter.checkedAt || data.generatedAt || '',
          statsBuiltAt: compact ? (data.builtAt || data.generatedAt || '') : '',
          history: fighter.historyComplete === true && Array.isArray(fighter.history)
            ? fighter.history
            : (compact
              ? (Array.isArray(fighter.recent) ? fighter.recent : [])
              : (Array.isArray(fighter.verifiedMeetings) && fighter.verifiedMeetings.length
                ? fighter.verifiedMeetings
                : (Array.isArray(fighter.history) ? fighter.history : []))),
          historyComplete: fighter.historyComplete === true && Array.isArray(fighter.history),
          booking: fighter.booking || null,
          ufcStatsId: fighter.ufcStatsId || fighter.meetingCoverage?.ufcStatsId || '',
          sourceUrl: fighter.sourceUrl || fighter.meetingCoverage?.sourceUrl || '',
          mirrorThrough: fighter.mirrorThrough || fighter.meetingCoverage?.mirrorThrough || data.mirrorThrough || null,
          latestBoutDate: fighter.latestBoutDate || null,
          bio: fighter.bio || null,
          stats: fighter.stats || null,
          career: fighter.career || null,
          opponentStrength: fighter.opponentStrength || null,
          careerHistorySource: fighter.careerHistorySource || null
        })).filter(fighter => fighter.id && fighter.name)
      };
    })().catch(error => {
      writerFighterDirectoryPromise = null;
      throw error;
    });

    return writerFighterDirectoryPromise;
  }

  function writerFighterMatches(directory, query, limit = 8) {
    const needle = normalizeFighterLookup(query);
    if (!needle || needle.length < 2) return [];
    return directory.fighters.map(fighter => {
      const name = normalizeFighterLookup(fighter.name);
      let score = 9;
      if (name === needle) score = 0;
      else if (name.startsWith(needle)) score = 1;
      else if (name.split(' ').some(part => part.startsWith(needle))) score = 2;
      else if (name.includes(needle)) score = 3;
      else return null;
      return { fighter, score };
    }).filter(Boolean).sort((a,b) => a.score - b.score || a.fighter.name.localeCompare(b.fighter.name))
      .slice(0,limit).map(entry => entry.fighter);
  }

  const writerAutoCorrectKey = 'matlock-writer:autocorrect';
  const writerAutoCorrectIgnoreKey = 'matlock-writer:autocorrect-ignore';
  const writerAutoCorrectWords = new Map([
    ['teh','the'],['hte','the'],['thsi','this'],['taht','that'],['adn','and'],
    ['woudl','would'],['coudl','could'],['shoudl','should'],['waht','what'],['wiht','with'],['wtiht','with'],
    ['becuase','because'],['becasue','because'],['definately','definitely'],['definetly','definitely'],
    ['seperate','separate'],['recieve','receive'],['wierd','weird'],['alot','a lot'],
    ['dont',"don't"],['doesnt',"doesn't"],['didnt',"didn't"],['cant',"can't"],['wont',"won't"],
    ['isnt',"isn't"],['wasnt',"wasn't"],['werent',"weren't"],['couldnt',"couldn't"],
    ['wouldnt',"wouldn't"],['shouldnt',"shouldn't"],['youre',"you're"],['theyre',"they're"],
    ['ive',"I've"],['im',"I'm"],['weve',"we've"],['thats',"that's"],['theres',"there's"],
    ['figher','fighter'],['figthers','fighters'],['fighers','fighters'],['strikng','striking'],
    ['wrestlng','wrestling'],['submision','submission'],['submisson','submission'],
    ['takedwon','takedown'],['takedwons','takedowns'],['oppnent','opponent'],['opponet','opponent'],
    ['decison','decision'],['knockot','knockout'],['kncokout','knockout'],
    ['cleean','clean'],['repeittiveness','repetitiveness'],['grammer','grammar'],['speling','spelling']
  ]);
  const writerAutoCorrectMmaWords = (
    'mma ufc pfl bellator pride rizin one fc dwcs contender apex octagon cage cagefighting ' +
    'bjj jiu jitsu jiujitsu grappler grappling wrestler wrestling kickboxing kickboxer muay thai ' +
    'tko ko koed knockout knockouts submission submissions subbed tapout tapout ground pound ' +
    'groundandpound clinch clinching takedown takedowns sprawled sprawl southpaw orthodox switch ' +
    'counterstriker counterstriking pressurefighter pressurefighting feint feints feinting jab ' +
    'cross hook uppercut overhand calfkick legkick headkick bodykick teep oblique guillotine ' +
    'armbar kimura americana omoplata darce anaconda triangle heelhook kneebar leglock rear naked ' +
    'rnc scramble scrambles scrambling underhook overhook whizzer mat return cagewalk wallwalk ' +
    'fight iq fightiq cardio gas tank gassed weightcut weighin weighins catchweight shortnotice ' +
    'moneyline underdog favorite favoured splitdecision unanimousdecision majoritydecision no contest'
  ).split(/\s+/);

  let writerAutoCorrectEnabled = true;
  let writerAutoCorrectFighterTokens = [];
  let writerAutoCorrectGlobalTokens = new Map();
  let writerAutoCorrectFighterTimer = 0;
  let writerAutoCorrectFeedbackTimer = 0;
  let writerAutoCorrectDirectoryIndexed = false;
  let writerAutoCorrectSmart = null;
  let writerAutoCorrectSmartPromise = null;
  let writerAutoCorrectLastChange = null;
  let writerAutoCorrectSuppressOnce = false;

  function writerAutoCorrectNormalizedToken(value) {
    return normalizeFighterLookup(value).replace(/\s+/g, '');
  }

  function writerAutoCorrectCase(original, replacement) {
    if (!replacement) return '';
    if (original.length > 1 && original === original.toUpperCase()) return replacement.toUpperCase();
    if (/^[A-ZÀ-ÖØ-Þ]/u.test(original)) return replacement.charAt(0).toUpperCase() + replacement.slice(1);
    return replacement;
  }

  function writerAutoCorrectCleanName(value) {
    return String(value || '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*_\x60]/g, '')
      .replace(/\s+#+\s*$/, '')
      .trim();
  }

  function writerAutoCorrectIgnoredWords() {
    try {
      const value = JSON.parse(localStorage.getItem(writerAutoCorrectIgnoreKey) || '[]');
      return Array.isArray(value) ? value.map(item => String(item || '').trim()).filter(Boolean) : [];
    } catch {
      return [];
    }
  }

  function writerAutoCorrectRememberIgnored(word) {
    const normalized = String(word || '').trim();
    if (!normalized) return;
    const current = writerAutoCorrectIgnoredWords();
    if (!current.some(item => item.toLowerCase() === normalized.toLowerCase())) {
      current.push(normalized);
      try { localStorage.setItem(writerAutoCorrectIgnoreKey, JSON.stringify(current.slice(-500))); } catch {}
    }
    writerAutoCorrectSmart?.addWord(normalized, { personal:true, preferCanonical:true });
  }

  async function loadWriterSmartAutoCorrect() {
    if (writerAutoCorrectSmart) return writerAutoCorrectSmart;
    if (writerAutoCorrectSmartPromise) return writerAutoCorrectSmartPromise;

    writerAutoCorrectSmartPromise = (async () => {
      const api = window.MatlockAutocorrectEngine;
      if (!api?.create) return null;
      const engine = api.create();
      await engine.init({
        dicUrl:'/assets/data/autocorrect/en-US.dic',
        affUrl:'/assets/data/autocorrect/en-US.aff'
      });
      engine.addWords(writerAutoCorrectMmaWords, { domain:true });
      engine.addWords(writerAutoCorrectIgnoredWords(), { personal:true });
      writerAutoCorrectSmart = engine;

      const status = app.querySelector('[data-autocorrect-status]');
      if (status && !status.textContent) status.textContent = 'Smart dictionary ready';
      window.clearTimeout(writerAutoCorrectFeedbackTimer);
      writerAutoCorrectFeedbackTimer = window.setTimeout(() => {
        if (status?.textContent === 'Smart dictionary ready') status.textContent = '';
      }, 1600);

      scheduleWriterAutoCorrectFighterRefresh(0);
      return engine;
    })().catch(error => {
      console.warn('Smart autocorrect dictionary failed to load.', error);
      writerAutoCorrectSmartPromise = null;
      return null;
    });

    return writerAutoCorrectSmartPromise;
  }

  function writerAutoCorrectActiveNames() {
    const names = new Set();
    const add = value => {
      const name = writerAutoCorrectCleanName(value);
      if (name && name.length >= 3) names.add(name);
    };

    String(bodyEditor.value || '').split(/\r?\n/).forEach(line => {
      const heading = line.match(/^\s*#{2,4}\s+(.+?)\s+(?:vs\.?|v\.?)\s+(.+?)\s*$/i);
      if (!heading) return;
      add(heading[1]);
      add(heading[2]);
    });

    htmlBlocks.forEach(block => {
      const meta = structuredMeta(block?.code);
      if (!meta) return;
      if (meta.type === 'tale') {
        add(meta.config?.a?.name);
        add(meta.config?.b?.name);
      } else if (meta.type === 'stats') {
        add(meta.config?.fighterA);
        add(meta.config?.fighterB);
      } else if (meta.type === 'pick') {
        add(meta.config?.fighter);
      }
    });

    return [...names];
  }

  function writerAutoCorrectBuildGlobalTokenIndex(directory) {
    if (writerAutoCorrectSmart) {
      (directory?.fighters || []).forEach(fighter => writerAutoCorrectSmart.addName(fighter.name));
    }
    if (writerAutoCorrectDirectoryIndexed) return;
    const seen = new Map();
    (directory?.fighters || []).forEach(fighter => {
      const tokens = String(fighter.name || '').match(/[\p{L}\p{M}'’.-]+/gu) || [];
      tokens.forEach(token => {
        const normalized = writerAutoCorrectNormalizedToken(token);
        if (normalized.length < 5) return;
        if (!seen.has(normalized)) {
          seen.set(normalized, token);
          return;
        }
        if (seen.get(normalized) !== token) seen.set(normalized, null);
      });
    });
    writerAutoCorrectGlobalTokens = seen;
    writerAutoCorrectDirectoryIndexed = true;
  }

  async function refreshWriterAutoCorrectFighters() {
    const requested = writerAutoCorrectActiveNames();
    let canonicalNames = requested;

    try {
      const directory = await loadWriterFighterDirectory();
      writerAutoCorrectBuildGlobalTokenIndex(directory);
      const exact = new Map(directory.fighters.map(fighter => [normalizeFighterLookup(fighter.name), fighter.name]));
      canonicalNames = requested.map(name => exact.get(normalizeFighterLookup(name)) || name);
    } catch {}

    const tokens = [];
    canonicalNames.forEach(name => {
      writerAutoCorrectSmart?.addName(name);
      const parts = String(name || '').match(/[\p{L}\p{M}'’.-]+/gu) || [];
      parts.forEach((token, index) => {
        const normalized = writerAutoCorrectNormalizedToken(token);
        if (normalized.length < 4) return;
        tokens.push({
          canonical: token,
          normalized,
          surname: index === parts.length - 1,
          fullName: name
        });
      });
    });

    const deduped = new Map();
    tokens.forEach(token => {
      const existing = deduped.get(token.normalized);
      if (!existing || (token.surname && !existing.surname)) deduped.set(token.normalized, token);
    });
    writerAutoCorrectFighterTokens = [...deduped.values()];

    const toggle = app.querySelector('[data-autocorrect-toggle]');
    if (toggle) {
      const count = canonicalNames.length;
      toggle.title = writerAutoCorrectSmart
        ? 'Smart dictionary on. Fighter-aware for ' + count + ' article name' + (count === 1 ? '' : 's') + '.'
        : 'Auto-correct common typos and recognize fighter names in this article.';
    }
  }

  function scheduleWriterAutoCorrectFighterRefresh(delay = 650) {
    window.clearTimeout(writerAutoCorrectFighterTimer);
    writerAutoCorrectFighterTimer = window.setTimeout(refreshWriterAutoCorrectFighters, delay);
  }

  function writerAutoCorrectDistance(a, b) {
    a = String(a || '');
    b = String(b || '');
    const rows = a.length + 1;
    const cols = b.length + 1;
    const matrix = Array.from({ length: rows }, () => Array(cols).fill(0));
    for (let i = 0; i < rows; i++) matrix[i][0] = i;
    for (let j = 0; j < cols; j++) matrix[0][j] = j;

    for (let i = 1; i < rows; i++) {
      for (let j = 1; j < cols; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(
          matrix[i - 1][j] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j - 1] + cost
        );
        if (
          i > 1 && j > 1 &&
          a[i - 1] === b[j - 2] &&
          a[i - 2] === b[j - 1]
        ) {
          matrix[i][j] = Math.min(matrix[i][j], matrix[i - 2][j - 2] + cost);
        }
      }
    }
    return matrix[a.length][b.length];
  }

  function writerAutoCorrectFighterReplacement(word) {
    const normalized = writerAutoCorrectNormalizedToken(word);
    if (!normalized || normalized.length < 4) return '';
    const startsUpper = /^[A-ZÀ-ÖØ-Þ]/u.test(word);

    const exactActive = writerAutoCorrectFighterTokens.filter(token => token.normalized === normalized);
    if (exactActive.length === 1) {
      const token = exactActive[0];
      const safeLowercase = token.surname && token.canonical.length >= 7;
      if (startsUpper || safeLowercase) return token.canonical === word ? '' : token.canonical;
    }

    if (startsUpper && normalized.length >= 5 && writerAutoCorrectGlobalTokens.has(normalized)) {
      const canonical = writerAutoCorrectGlobalTokens.get(normalized);
      if (canonical && canonical !== word) return canonical;
    }

    if (normalized.length < 5) return '';
    const maxDistance = normalized.length >= 8 ? 2 : 1;
    const candidates = writerAutoCorrectFighterTokens
      .filter(token => startsUpper || (token.surname && token.canonical.length >= 7))
      .map(token => ({ token, distance: writerAutoCorrectDistance(normalized, token.normalized) }))
      .filter(item => item.distance > 0 && item.distance <= maxDistance)
      .sort((a, b) => a.distance - b.distance || Number(b.token.surname) - Number(a.token.surname));

    if (!candidates.length) return '';
    if (candidates[1] && candidates[1].distance === candidates[0].distance && candidates[1].token.normalized !== candidates[0].token.normalized) return '';
    return candidates[0].token.canonical;
  }

  function writerAutoCorrectSafeContext(wordStart) {
    const before = bodyEditor.value.slice(0, wordStart);
    const fenceCount = (before.match(/\x60\x60\x60/g) || []).length;
    if (fenceCount % 2) return false;

    const lineStart = before.lastIndexOf('\n') + 1;
    const linePrefix = before.slice(lineStart);
    if (/^\s*\[HTML VISUAL ·/i.test(linePrefix)) return false;
    if (/(?:https?:\/\/|www\.|mailto:)\S*$/i.test(linePrefix)) return false;
    if (linePrefix.lastIndexOf('](') > linePrefix.lastIndexOf(')')) return false;
    if (linePrefix.lastIndexOf('<') > linePrefix.lastIndexOf('>')) return false;
    if ((linePrefix.match(/\x60/g) || []).length % 2) return false;
    return true;
  }

  function writerAutoCorrectSentenceStart(wordStart) {
    const before = bodyEditor.value.slice(0, wordStart);
    const trimmed = before.replace(/\s+$/, '');
    if (!trimmed) return true;
    return /(?:^|[.!?]\s*)$/u.test(trimmed) || /\n\s*(?:#{1,6}\s+|[-*+]\s+|\d+[.)]\s+)?$/u.test(before);
  }

  function writerAutoCorrectApplyChange(word, replacement, wordStart, wordEnd, cursor) {
    const value = bodyEditor.value;
    bodyEditor.value = value.slice(0, wordStart) + replacement + value.slice(wordEnd);
    const nextCursor = cursor + replacement.length - word.length;
    bodyEditor.setSelectionRange(nextCursor, nextCursor);

    writerAutoCorrectLastChange = {
      original:word,
      replacement,
      start:wordStart,
      at:Date.now()
    };
    writerAutoCorrectSmart?.learnCorrection(word, replacement);

    const feedback = app.querySelector('[data-autocorrect-status]');
    if (feedback) {
      feedback.textContent = 'Fixed ' + word + ' → ' + replacement + ' · click to undo';
      feedback.title = 'Click to undo this correction and remember the original word.';
      feedback.dataset.autocorrectUndo = 'true';
      window.clearTimeout(writerAutoCorrectFeedbackTimer);
      writerAutoCorrectFeedbackTimer = window.setTimeout(() => {
        feedback.textContent = '';
        feedback.title = '';
        delete feedback.dataset.autocorrectUndo;
      }, 4200);
    }
  }

  function applyWriterAutoCorrect(event) {
    if (writerAutoCorrectSuppressOnce) {
      writerAutoCorrectSuppressOnce = false;
      return false;
    }
    if (!writerAutoCorrectEnabled || event?.isComposing) return false;
    if (event && !['insertText','insertLineBreak','insertParagraph'].includes(event.inputType || '')) return false;
    if (bodyEditor.selectionStart !== bodyEditor.selectionEnd) return false;

    const cursor = bodyEditor.selectionStart;
    const before = bodyEditor.value.slice(0, cursor);
    const token = window.MatlockAutocorrectEngine?.extractTrailingToken?.(before) ||
      (() => {
        const match = before.match(/([\p{L}\p{M}](?:[\p{L}\p{M}'’-]*[\p{L}\p{M}])?)([\s.,!?;:)\]}'’"”]+)$/u);
        if (!match) return null;
        return {
          word: match[1],
          boundary: match[2],
          wordStart: before.length - match[2].length - match[1].length,
          wordEnd: before.length - match[2].length
        };
      })();
    if (!token) return false;

    const { word, boundary, wordStart, wordEnd } = token;
    if (!writerAutoCorrectSafeContext(wordStart)) return false;

    const ignored = writerAutoCorrectIgnoredWords();
    if (ignored.some(item => item.toLowerCase() === word.toLowerCase())) return false;

    const lower = word.toLowerCase();
    let replacement = writerAutoCorrectWords.get(lower) || '';
    if (replacement) replacement = writerAutoCorrectCase(word, replacement);

    if (!replacement) replacement = writerAutoCorrectFighterReplacement(word);

    if (!replacement && writerAutoCorrectSmart) {
      const sentenceStart = writerAutoCorrectSentenceStart(wordStart);
      const capitalized = /^[A-ZÀ-ÖØ-Þ]/u.test(word);
      const suggestion = writerAutoCorrectSmart.suggest(word, { sentenceStart, capitalized });
      if (suggestion?.replacement) {
        const allow = suggestion.confidence === 'high' ||
          (!capitalized && suggestion.confidence === 'medium') ||
          (sentenceStart && suggestion.confidence === 'medium');
        if (allow) replacement = suggestion.replacement;
      }
    }

    if (!replacement || replacement === word) return false;
    writerAutoCorrectApplyChange(word, replacement, wordStart, wordEnd, cursor);
    return true;
  }

  function undoWriterAutoCorrect() {
    const change = writerAutoCorrectLastChange;
    if (!change || Date.now() - change.at > 12000) return false;
    const current = bodyEditor.value.slice(change.start, change.start + change.replacement.length);
    if (current !== change.replacement) return false;

    const cursor = bodyEditor.selectionStart;
    bodyEditor.value =
      bodyEditor.value.slice(0, change.start) +
      change.original +
      bodyEditor.value.slice(change.start + change.replacement.length);

    const delta = change.original.length - change.replacement.length;
    const nextCursor = cursor > change.start ? Math.max(change.start + change.original.length, cursor + delta) : cursor;
    bodyEditor.setSelectionRange(nextCursor, nextCursor);
    writerAutoCorrectRememberIgnored(change.original);
    writerAutoCorrectSuppressOnce = true;
    bodyEditor.dispatchEvent(new Event('input', { bubbles:true }));

    const feedback = app.querySelector('[data-autocorrect-status]');
    if (feedback) {
      feedback.textContent = 'Restored ' + change.original + ' · learned as allowed';
      feedback.title = '';
      delete feedback.dataset.autocorrectUndo;
      window.clearTimeout(writerAutoCorrectFeedbackTimer);
      writerAutoCorrectFeedbackTimer = window.setTimeout(() => { feedback.textContent = ''; }, 2200);
    }
    writerAutoCorrectLastChange = null;
    return true;
  }

  function setWriterAutoCorrectEnabled(enabled, { persist = true } = {}) {
    writerAutoCorrectEnabled = Boolean(enabled);
    const toggle = app.querySelector('[data-autocorrect-toggle]');
    if (toggle) {
      toggle.setAttribute('aria-pressed', String(writerAutoCorrectEnabled));
      toggle.setAttribute('aria-label', 'Auto-correct is ' + (writerAutoCorrectEnabled ? 'on' : 'off'));
      toggle.textContent = writerAutoCorrectEnabled ? 'Auto-correct' : 'Auto-correct off';
    }
    bodyEditor.setAttribute('autocorrect', writerAutoCorrectEnabled ? 'on' : 'off');
    if (persist) {
      try { localStorage.setItem(writerAutoCorrectKey, writerAutoCorrectEnabled ? 'on' : 'off'); } catch {}
    }
  }

  function initializeWriterAutoCorrect() {
    let saved = '';
    try { saved = localStorage.getItem(writerAutoCorrectKey) || ''; } catch {}
    setWriterAutoCorrectEnabled(saved !== 'off', { persist:false });

    app.querySelector('[data-autocorrect-toggle]')?.addEventListener('click', () => {
      setWriterAutoCorrectEnabled(!writerAutoCorrectEnabled);
      if (writerAutoCorrectEnabled) {
        void loadWriterSmartAutoCorrect();
        scheduleWriterAutoCorrectFighterRefresh(0);
      }
    });

    app.querySelector('[data-autocorrect-status]')?.addEventListener('click', event => {
      if (event.currentTarget?.dataset.autocorrectUndo === 'true') undoWriterAutoCorrect();
    });

    bodyEditor.addEventListener('input', event => {
      applyWriterAutoCorrect(event);
      scheduleWriterAutoCorrectFighterRefresh();
    });

    if (writerAutoCorrectEnabled) void loadWriterSmartAutoCorrect();
    scheduleWriterAutoCorrectFighterRefresh(0);
  }

  function lookupStatusElement(input) {
    const host = input?.closest('.writer-field');
    if (!host) return null;
    let status = host.querySelector('.writer-fighter-source-status');
    if (!status) {
      status = document.createElement('small');
      status.className = 'writer-fighter-source-status';
      status.setAttribute('aria-live','polite');
      host.append(status);
    }
    return status;
  }

  function setLookupStatus(input, state, message) {
    const status = lookupStatusElement(input);
    if (!status) return;
    status.dataset.state = state || '';
    status.textContent = message || '';
  }

  function lookupMenuElement(input) {
    const host = input?.closest('.writer-field');
    if (!host) return null;
    host.classList.add('writer-fighter-lookup-field');
    let menu = host.querySelector('.writer-fighter-suggestions');
    if (!menu) {
      menu = document.createElement('div');
      menu.className = 'writer-fighter-suggestions';
      menu.setAttribute('role','listbox');
      menu.hidden = true;
      host.append(menu);
    }
    return menu;
  }

  function formatLookupDate(value) {
    if (!value) return 'unknown';
    const date = new Date(value + (String(value).length === 10 ? 'T12:00:00' : ''));
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
  }

  function ageFromDob(value) {
    if (!value) return '';
    const dob = new Date(value);
    if (Number.isNaN(dob.getTime())) return '';
    const now = new Date();
    let age = now.getFullYear() - dob.getFullYear();
    const beforeBirthday = now.getMonth() < dob.getMonth() ||
      now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate();
    if (beforeBirthday) age--;
    return age >= 0 && age < 100 ? String(age) : '';
  }

  function compactFightDetail(fight) {
    return [fight.method || '', fight.date ? formatLookupDate(fight.date) : ''].filter(Boolean).join(' · ');
  }

  function recentRowsFromFighter(fighter, liveProfile = null) {
    const live = Array.isArray(liveProfile?.recent) ? liveProfile.recent : [];
    const history = live.length ? live : (fighter.history || []);
    return history.slice(0,5).map(fight => ({
      result: fight.result || '',
      opponent: fight.opponent || fight.opponentName || '',
      detail: compactFightDetail(fight),
      promotion: recentPromotion(fight),
      round: /\b(?:KO|TKO|Submission|DQ|No Contest)\b/i.test(String(fight.method||'')) ? String(fight.round||'') : ''
    })).filter(row => row.result || row.opponent);
  }

  function recordFromHistory(history, classes = null) {
    return writerFighterRecords.record(history, classes);
  }

  function subtractRecords(overall, ufc) {
    return writerFighterRecords.subtract(overall, ufc);
  }

  function lastFiveFromRows(rows) {
    const counts = { W:0, L:0, D:0, NC:0 };
    for (const row of (rows || []).slice(0,5)) {
      const result = String(row?.result || '').toUpperCase();
      if (Object.hasOwn(counts,result)) counts[result]++;
    }
    const total = counts.W + counts.L + counts.D + counts.NC;
    if (!total) return '';
    return counts.W + '-' + counts.L + (counts.D ? '-' + counts.D : '') + (counts.NC ? ' (' + counts.NC + ' NC)' : '');
  }

  function displayComparisonValue(value) {
    return value === null || value === undefined || value === '' ? 'N/A' : value;
  }

  function setComparisonValue(container, label, side, value) {
    if (!container || value === null || value === undefined || value === '') return;
    const wanted = normalizeFighterLookup(label);
    const row = [...container.querySelectorAll('.writer-comparison-row')].find(item =>
      normalizeFighterLookup(item.querySelector('[data-structured-label]')?.value) === wanted
    );
    if (!row) return;
    const input = row.querySelector(side === 'a' ? '[data-structured-a]' : '[data-structured-b]');
    if (input) input.value = String(value);
  }

  function applyCareerComparisonValues(container, side, career) {
    const source = career || {};
    const entries = [
      [['Total Finishes'], source.totalFinishes],
      [['TKO / KO','KO / TKO','KO / TKO Wins','TKO / KO Wins','Knockout Wins'], source.winsByKnockout],
      [['Submission','Submission Wins'], source.winsBySubmission],
      [['Decision Wins','Decisions'], source.decisionWins],
      [['Unanimous Decision','Unanimous Decision Wins'], source.decisionBreakdownComplete === false ? null : source.unanimousDecisionWins],
      [['Split Decision','Split Decision Wins'], source.decisionBreakdownComplete === false ? null : source.splitDecisionWins],
      [['Majority Decision','Majority Decision Wins'], source.decisionBreakdownComplete === false ? null : source.majorityDecisionWins]
    ];
    for (const [labels,value] of entries) for (const label of labels) setComparisonValue(container,label,side,displayComparisonValue(value));
  }

  function fighterSourceMeta(input) {
    if (!input) return null;
    return {
      fighterId: input.dataset.fighterId || null,
      ufcStatsId: input.dataset.ufcStatsId || null,
      mode: input.dataset.sourceMode || null,
      fetchedAt: input.dataset.sourceFetchedAt || null,
      latestBoutDate: input.dataset.latestBoutDate || null,
      bookingDate: input.dataset.bookingDate || null,
      sourceUrl: input.dataset.sourceUrl || null
    };
  }

  async function fetchLiveWriterFighter(fighter) {
    if (!fighter?.name || !authBase) return null;
    const cacheKey = fighter.ufcStatsId || fighter.id || normalizeFighterLookup(fighter.name);
    const cached = writerFighterLiveCache.get(cacheKey);
    if (cached && Date.now() - cached.savedAt < 5 * 60 * 1000) return cached.data;
    const generatedStatsId = String(fighter.id || '').startsWith('ufcstats-');
    const query = new URLSearchParams({
      slug:fighter.athleteSlug || (generatedStatsId ? '' : fighter.id || ''),
      name:fighter.name || ''
    });
    if (fighter.ufcStatsId) query.set('id',fighter.ufcStatsId);
    if (fighter.bio?.dob) query.set('dob',fighter.bio.dob);
    if (fighter.bio?.height) query.set('height',fighter.bio.height);
    if (fighter.bio?.weight) query.set('weight',fighter.bio.weight);
    const response = await fetch(authBase + '/api/writer/fighter?' + query.toString(), {
      method:'GET',
      mode:'cors',
      cache:'no-store',
      signal:AbortSignal.timeout(8000),
      headers:{Accept:'application/json'}
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok || !data.profile) throw new Error(data.error || 'Live fighter lookup failed.');
    writerFighterLiveCache.set(cacheKey,{savedAt:Date.now(),data});
    return data;
  }

  async function fetchMemberWriterFighter(fighter) {
    const id = writerMemberIds.get(fighter.id);
    const ufcStatsId = fighter.ufcStatsId;
    if (fighter.ambiguousName || (!id && !/^[a-f0-9]{16}$/.test(ufcStatsId))) return null;
    const query = new URLSearchParams(id ? { id } : { ufcStatsId });
    const data = await memberWriterRequest('/fighter-stats?' + query, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3500)
    });
    if (!data.ok || !/^master-FTR-\d{4,8}$/.test(data.fighterId || '') ||
        (id ? data.fighterId !== id : data.ufcStatsId !== ufcStatsId) || !/^[a-f0-9]{64}$/.test(data.revision || '') ||
        !data.profile?.name || normalizeFighterLookup(data.profile.name) !== normalizeFighterLookup(fighter.name)) return null;
    return data;
  }

  function applyMemberWriterFighter(dialog,type,side,fighter,member,provider) {
    if (!member) return false;
    const profile = member.profile;
    if (type === 'stats') {
      const through = profile.stats?.sample?.latestBoutDate;
      const providerThrough = provider?.profile?.stats?.sample?.latestBoutDate ||
        (provider?.liveUfcStats ? provider.profile?.latestBoutDate : null);
      if (provider?.liveUfcStats && provider.profile?.stats && !providerThrough) return false;
      const displayed = providerThrough || fighter.stats?.sample?.latestBoutDate;
      if (!through || (displayed && through < displayed)) return false;
      applyLiveWriterFighter(dialog,type,side,fighter,{ profile: { stats: profile.stats } });
      return true;
    }
    const rows = dialog.querySelector('[data-tale-row-list]');
    setComparisonValue(rows,'Age',side,profile.age);
    setComparisonValue(rows,'Height',side,profile.height);
    setComparisonValue(rows,'Arm Reach',side,profile.reach);
    const recent = new Map();
    // Keep verified external fights outside archive coverage and overlay exact official results.
    const providerRecent = provider?.profile?.recent?.length ? provider.profile.recent : fighter.history;
    const memberRecent = Array.isArray(profile.recent) ? profile.recent : [];
    for (const fight of [...(providerRecent || []), ...memberRecent]) {
      const opponent = normalizeFighterLookup(fight.opponent || fight.opponentName);
      if (opponent && /^\d{4}-\d{2}-\d{2}$/.test(fight.date || '')) recent.set(fight.date + '|' + opponent,fight);
    }
    if (recent.size && memberRecent.length) {
      const latest = [...recent.values()].sort((a,b) => b.date.localeCompare(a.date)).slice(0,5);
      const form = recentRowsFromFighter(fighter,{ recent: latest });
      renderRecentRows(dialog.querySelector('[data-tale-form-list="' + side + '"]'),form);
      const lastFive = dialog.querySelector('[data-tale-last5="' + side + '"]');
      if (lastFive) lastFive.value = lastFiveFromRows(form);
      return latest.some(fight => memberRecent.includes(fight)) || Boolean(profile.age || profile.height || profile.reach);
    }
    return Boolean(profile.age || profile.height || profile.reach);
  }

  function parseOpponentRecord(value) {
    const match = String(value || '').match(/\b(\d+)\s*-\s*(\d+)(?:\s*-\s*(\d+))?/);
    if (!match) return null;
    return {
      wins:Number(match[1]),
      losses:Number(match[2]),
      draws:Number(match[3] || 0)
    };
  }

  function canAutoFillTaleOpponentStrength(recordInput,pctInput) {
    if (!recordInput || !pctInput) return false;
    const recordValue=recordInput.value.trim();
    const pctValue=pctInput.value.trim();
    if (!recordValue && !pctValue) return true;
    const autoRecord=recordInput.dataset.autoOpponentValue || '';
    const autoPct=pctInput.dataset.autoOpponentValue || '';
    return Boolean(autoRecord || autoPct) && recordValue === autoRecord && pctValue === autoPct;
  }

  async function populateTaleOpponentStrength(dialog,side,fighter,liveProfile=null) {
    if (!dialog || !fighter || !liveProfile?.historyComplete || !Array.isArray(liveProfile.history)) return;
    const recordInput=dialog.querySelector('[data-tale-opponents-record="' + side + '"]');
    const pctInput=dialog.querySelector('[data-tale-opponents-pct="' + side + '"]');
    if (!canAutoFillTaleOpponentStrength(recordInput,pctInput)) return;

    const opponents=liveProfile.history.map(row => String(row?.opponent || '').trim()).filter(Boolean);
    if (!opponents.length) return;

    const requestKey=normalizeFighterLookup(fighter.name) + '|' +
      opponents.map(normalizeFighterLookup).join('|');
    recordInput.dataset.opponentStrengthRequest=requestKey;
    pctInput.dataset.opponentStrengthRequest=requestKey;

    let directory;
    try {
      directory=await loadWriterFighterDirectory();
    } catch {
      return;
    }

    const uniqueNames=[...new Map(opponents.map(name => [normalizeFighterLookup(name),name])).values()];
    const recordByName=new Map();
    let cursor=0;
    const workers=Array.from({length:Math.min(4,uniqueNames.length)},async () => {
      while (cursor < uniqueNames.length) {
        const name=uniqueNames[cursor++];
        const wanted=normalizeFighterLookup(name);
        const candidates=directory.fighters.filter(item => normalizeFighterLookup(item.name) === wanted);
        if (candidates.length > 1 || candidates[0]?.ambiguousName) { recordByName.set(wanted,null); return; }
        const cachedOpponent=candidates[0];
        const cachedRecord=parseOpponentRecord(cachedOpponent?.record);
        if (cachedRecord) {
          recordByName.set(wanted,cachedRecord);
          continue;
        }
        try {
          const payload=await fetchLiveWriterFighter({name});
          recordByName.set(wanted,parseOpponentRecord(payload?.profile?.record));
        } catch {
          recordByName.set(wanted,null);
        }
      }
    });
    await Promise.all(workers);

    if (recordInput.dataset.opponentStrengthRequest !== requestKey ||
        pctInput.dataset.opponentStrengthRequest !== requestKey ||
        !canAutoFillTaleOpponentStrength(recordInput,pctInput)) return;

    const records=opponents.map(name => recordByName.get(normalizeFighterLookup(name)) || null);

    // Never publish a partial strength-of-schedule number as if it were complete.
    if (records.some(record => !record)) {
      if (recordInput.value === (recordInput.dataset.autoOpponentValue || '')) recordInput.value='';
      if (pctInput.value === (pctInput.dataset.autoOpponentValue || '')) pctInput.value='';
      delete recordInput.dataset.autoOpponentValue;
      delete pctInput.dataset.autoOpponentValue;
      return;
    }

    const wins=records.reduce((total,record) => total + record.wins,0);
    const losses=records.reduce((total,record) => total + record.losses,0);
    const denominator=wins + losses;
    if (!denominator) return;

    const combined=wins + '-' + losses;
    const winPct=Math.round((wins / denominator) * 100) + '%';
    recordInput.value=combined;
    pctInput.value=winPct;
    recordInput.dataset.autoOpponentValue=combined;
    pctInput.dataset.autoOpponentValue=winPct;
  }

  function applyCachedWriterFighter(dialog, type, side, fighter) {
    if (type === 'stats') {
      const input = dialog.querySelector('[data-stats-fighter="' + side + '"]');
      if (input) input.value = fighter.name;
      const rows = dialog.querySelector('[data-stats-row-list]');
      const values = [
        ['Significant Strikes / Minute',displayComparisonValue(fighter.stats?.slpm)],
        ['Sig. Strikes Absorbed / Minute',displayComparisonValue(fighter.stats?.sapm)],
        ['Striking Accuracy',displayComparisonValue(fighter.stats?.strAccuracy)],
        ['Striking Defense',displayComparisonValue(fighter.stats?.strDefense)],
        ['Takedowns / 15 Minutes',displayComparisonValue(fighter.stats?.tdAvg)],
        ['Takedown Accuracy',displayComparisonValue(fighter.stats?.tdAccuracy)],
        ['Takedown Defense',displayComparisonValue(fighter.stats?.tdDefense)],
        ['Submission Attempts / 15',displayComparisonValue(fighter.stats?.subAvg)]
      ];
      for (const [label,value] of values) setComparisonValue(rows,label,side,value);
      refreshStatsNameHeaders(dialog);
      return;
    }

    const nameInput = dialog.querySelector(side === 'a' ? '[data-tale-a]' : '[data-tale-b]');
    if (nameInput) nameInput.value = fighter.name;
    const division = dialog.querySelector('[data-tale-division="' + side + '"]');
    if (division && fighter.division) division.value = fighter.division;
    const rankField=dialog.querySelector('[data-tale-meta-rank="'+side+'"]');
    if (rankField) rankField.value=''; // New fighter: never carry over the previous fighter's rank.
    const image = dialog.querySelector('[data-tale-image-path="' + side + '"]');
    if (image && fighter.image) {
      const previousImage = image.value.trim();
      if (previousImage && previousImage !== fighter.image) {
        const xInput=dialog.querySelector('[data-tale-image-x="' + side + '"]');
        const yInput=dialog.querySelector('[data-tale-image-y="' + side + '"]');
        const zoomInput=dialog.querySelector('[data-tale-image-zoom="' + side + '"]');
        if (xInput) xInput.value='50';
        if (yInput) yInput.value='50';
        if (zoomInput) zoomInput.value='100';
      }
      image.value = fighter.image;
    }
    const recent = recentRowsFromFighter(fighter);
    renderRecentRows(dialog.querySelector('[data-tale-form-list="' + side + '"]'),recent);
    const last5 = dialog.querySelector('[data-tale-last5="' + side + '"]');
    if (last5 && recent.length) last5.value = lastFiveFromRows(recent);
    const rows = dialog.querySelector('[data-tale-row-list]');
    const ufcRecord = fighter.ufcRecord || (fighter.historyComplete ? recordFromHistory(fighter.history,new Set(['ufc'])) : '');
    setComparisonValue(rows,'Record',side,displayComparisonValue(fighter.record));
    setComparisonValue(rows,'Age',side,displayComparisonValue(ageFromDob(fighter.bio?.dob)));
    setComparisonValue(rows,'Height',side,displayComparisonValue(fighter.bio?.height));
    setComparisonValue(rows,'Arm Reach',side,displayComparisonValue(fighter.bio?.reach));
    setComparisonValue(rows,'UFC Record',side,displayComparisonValue(ufcRecord));
    setComparisonValue(rows,'Record Outside UFC',side,displayComparisonValue(fighter.recordOutsideUfc || subtractRecords(fighter.record,ufcRecord)));
    applyCareerComparisonValues(rows,side,fighter.career);
    const strength=fighter.opponentStrength;
    // Keep the verified computed quality with its fighter; never infer it from the
    // visible last-five opponent rows or carry it into a different selection.
    if (strength?.quality?.complete) {
      dialog.dataset['taleQuality'+side.toUpperCase()]=JSON.stringify(strength.quality);
    } else {
      delete dialog.dataset['taleQuality'+side.toUpperCase()];
    }
    if (strength?.complete && strength.record && Number.isFinite(Number(strength.winPct))) {
      const recordInput=dialog.querySelector('[data-tale-opponents-record="' + side + '"]');
      const pctInput=dialog.querySelector('[data-tale-opponents-pct="' + side + '"]');
      if (canAutoFillTaleOpponentStrength(recordInput,pctInput)) {
        const pct=Number(strength.winPct) + '%';
        recordInput.value=strength.record;
        pctInput.value=pct;
        recordInput.dataset.autoOpponentValue=strength.record;
        pctInput.dataset.autoOpponentValue=pct;
      }
    }
    refreshTaleNameHeaders(dialog);
    taleImagePreview(side);
  }

  function applyLiveWriterFighter(dialog, type, side, fighter, payload) {
    const profile = payload?.profile || {};
    if (type === 'stats') {
      const rows = dialog.querySelector('[data-stats-row-list]');
      const values = [
        ['Significant Strikes / Minute',profile.stats?.slpm],
        ['Sig. Strikes Absorbed / Minute',profile.stats?.sapm],
        ['Striking Accuracy',profile.stats?.strAccuracy],
        ['Striking Defense',profile.stats?.strDefense],
        ['Takedowns / 15 Minutes',profile.stats?.tdAvg],
        ['Takedown Accuracy',profile.stats?.tdAccuracy],
        ['Takedown Defense',profile.stats?.tdDefense],
        ['Submission Attempts / 15',profile.stats?.subAvg]
      ];
      for (const [label,value] of values) setComparisonValue(rows,label,side,value);
      return;
    }

    const rows = dialog.querySelector('[data-tale-row-list]');
    const overall = profile.record || fighter.record || '';
    const ufcRecord = profile.ufcRecord || fighter.ufcRecord || (fighter.historyComplete ? recordFromHistory(fighter.history,new Set(['ufc'])) : '');
    setComparisonValue(rows,'Record',side,overall);
    setComparisonValue(rows,'Age',side,ageFromDob(profile.dob));
    setComparisonValue(rows,'Height',side,profile.height);
    setComparisonValue(rows,'Arm Reach',side,profile.reach);
    setComparisonValue(rows,'UFC Record',side,ufcRecord);
    setComparisonValue(rows,'Record Outside UFC',side,subtractRecords(overall,ufcRecord));
    const mergedCareer = {...(fighter.career || {})};
    for (const [key,value] of Object.entries(profile.career || {})) {
      if (value !== null && value !== undefined && value !== '') mergedCareer[key] = value;
    }
    applyCareerComparisonValues(rows,side,mergedCareer);

    const recent = recentRowsFromFighter(fighter,profile);
    if (recent.length) {
      renderRecentRows(dialog.querySelector('[data-tale-form-list="' + side + '"]'),recent);
      const last5 = dialog.querySelector('[data-tale-last5="' + side + '"]');
      if (last5) last5.value = lastFiveFromRows(recent);
    }
    const strengthHistory = profile?.historyComplete && Array.isArray(profile.history)
      ? profile
      : (fighter?.historyComplete && Array.isArray(fighter.history)
        ? { historyComplete: true, history: fighter.history }
        : profile);
    populateTaleOpponentStrength(dialog,side,fighter,strengthHistory);
  }

  function cachedSourceStateForFighter(fighter) {
    const latest = fighter.latestBoutDate || fighter.stats?.sample?.latestBoutDate || fighter.history?.[0]?.date || null;
    const bookingDate = fighter?.booking?.date || null;
    const todayValue = today();
    if (!fighter.stats) {
      return {
        state:'verified',
        text:'No UFCStats sample yet · unavailable Stats fields marked N/A' +
          (fighter.careerSource?.source ? ' · career verified via ' + fighter.careerSource.source : '')
      };
    }
    const pendingKnownFight = bookingDate && bookingDate <= todayValue && (!latest || latest < bookingDate);
    if (pendingKnownFight) {
      return {
        state:'warning',
        text:'Verified UFCStats mirror has not posted the known ' + formatLookupDate(bookingDate) +
          ' fight yet. Stats currently run through ' + formatLookupDate(latest || fighter.mirrorThrough) + '.'
      };
    }
    const refreshed = fighter.statsBuiltAt || fighter.checkedAt;
    return {
      state:'verified',
      text:'VERIFIED UFCStats mirror · stats through ' + formatLookupDate(latest || fighter.mirrorThrough) +
        (refreshed ? ' · refreshed ' + new Date(refreshed).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}) : '')
    };
  }

  function sourceStateForFighter(fighter, payload) {
    const latest = payload?.profile?.latestBoutDate || fighter.latestBoutDate || fighter.stats?.sample?.latestBoutDate || null;
    const bookingDate = fighter?.booking?.date || null;
    const todayValue = today();
    const pendingKnownFight = bookingDate && bookingDate <= todayValue && (!latest || latest < bookingDate);
    if (pendingKnownFight) {
      return {
        state:'warning',
        text:'Update pending · known ' + formatLookupDate(bookingDate) + ' fight is not in the stat sample yet · using through ' + formatLookupDate(latest) + '.'
      };
    }
    if (!payload?.liveUfcStats) {
      const careerStatus = payload?.liveCareerFallback
        ? ' · career checked live via ' + (payload.careerSource || 'fallback')
        : (payload?.liveUfcProfile ? ' · UFC profile checked live' : '');
      if (!fighter.stats) {
        return {
          state:'verified',
          text:'No UFCStats sample yet · unavailable Stats fields marked N/A' + careerStatus
        };
      }
      return {
        state:'verified',
        text:'Verified UFCStats data loaded · live UFCStats probe unavailable' +
          careerStatus +
          ' · sample through ' + formatLookupDate(latest)
      };
    }
    return {
      state:'live',
      text:'LIVE UFCStats · latest bout ' + formatLookupDate(latest) + ' · checked ' +
        new Date(payload.fetchedAt).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})
    };
  }

  // A delayed provider response must not overwrite a correction made during lookup.
  function fighterSideSnapshot(dialog,type,side) {
    const valueNodes = [...dialog.querySelectorAll('[data-structured-'+side+'], [data-structured-label]')];
    const ownFields = type === 'tale'
      ? ['tale-division','tale-meta-rank','tale-odds','tale-last5','tale-image-path','tale-image-x','tale-image-y','tale-image-zoom']
      : ['stats-meta-rank'];
    for (const key of ownFields) {
      const field=dialog.querySelector('[data-'+key+'="'+side+'"]');
      if (field) valueNodes.push(field);
    }
    if (type === 'tale') valueNodes.push(...dialog.querySelectorAll('[data-tale-form-list="'+side+'"] input, [data-tale-form-list="'+side+'"] select'));
    return JSON.stringify(valueNodes.map(node=>node.value));
  }

  async function selectWriterFighter(input, fighter, type, side) {
    const dialog = type === 'stats' ? app.querySelector('[data-stats-dialog]') : app.querySelector('[data-tale-dialog]');
    if (!input || !fighter || !dialog) return;
    const selection = {};
    writerFighterSelections.set(input,selection);
    input.dataset.fighterId = fighter.id;
    input.dataset.ufcStatsId = fighter.ufcStatsId || '';
    input.dataset.bookingDate = fighter.booking?.date || '';
    input.value = fighter.name;
    applyCachedWriterFighter(dialog,type,side,fighter);
    const cachedState = cachedSourceStateForFighter(fighter);
    let baseline = fighterSideSnapshot(dialog,type,side);
    const canApply = () => {
      if (writerFighterSelections.get(input) !== selection || !dialog.open) return false;
      if (fighterSideSnapshot(dialog,type,side) === baseline) return true;
      input.dataset.sourceMode = 'manual-review';
      setLookupStatus(input,'warning','Manual edits preserved · automatic refresh skipped');
      return false;
    };
    input.dataset.sourceMode = 'verified-cache';
    input.dataset.sourceFetchedAt = fighter.statsBuiltAt || fighter.checkedAt || '';
    input.dataset.latestBoutDate = fighter.latestBoutDate || fighter.stats?.sample?.latestBoutDate || fighter.history?.[0]?.date || '';
    input.dataset.sourceUrl = fighter.sourceUrl || '';
    // Name-only live career fallbacks can replace a correctly selected same-name
    // fighter with another person's record. Use the ID-bound local index instead.
    if (fighter.ambiguousName) {
      setLookupStatus(input,cachedState.state,cachedState.text);
      return;
    }
    setLookupStatus(input,cachedState.state,cachedState.text + ' · checking live…');

    try {
      const memberLookup = fetchMemberWriterFighter(fighter).catch(() => null);
      const payload = await fetchLiveWriterFighter(fighter).catch(() => null);
      if (!canApply()) return;
      const cachedThrough = fighter.stats?.sample?.latestBoutDate || '';
      const liveThrough = payload?.profile?.stats?.sample?.latestBoutDate || payload?.profile?.statsThrough || '';
      const staleStats = type === 'stats' && cachedThrough && liveThrough && liveThrough < cachedThrough;
      const applicable = staleStats ? null : payload;
      if (applicable) applyLiveWriterFighter(dialog,type,side,fighter,applicable);
      baseline = fighterSideSnapshot(dialog,type,side);
      const member = await memberLookup;
      if (!canApply()) return;
      const usedMember = applyMemberWriterFighter(dialog,type,side,fighter,member,applicable);
      if (usedMember) {
        input.dataset.sourceMode = 'referee-report';
        input.dataset.sourceFetchedAt = new Date().toISOString();
        const through = type === 'stats' ? member.profile.stats.sample.latestBoutDate : member.profile.recent?.[0]?.date;
        const latest = [through,payload?.profile?.latestBoutDate,input.dataset.latestBoutDate].filter(Boolean).sort().at(-1);
        if (latest) input.dataset.latestBoutDate = latest;
        const pending = type === 'stats' && (
          through < member.profile.recent?.[0]?.date ||
          (fighter.booking?.date && fighter.booking.date <= today() && through < fighter.booking.date)
        );
        setLookupStatus(input,pending ? 'warning' : 'verified','Referee Report data loaded' +
          (through ? ' · through ' + formatLookupDate(through) : '') + (pending ? ' · known bout pending in stat sample' : ''));
        return;
      }
      if (staleStats) {
        setLookupStatus(input,'warning','Older live sample ignored · cached statistics retained through '+formatLookupDate(cachedThrough));
        return;
      }
      if (!payload) throw new Error('Live refresh unavailable.');
      input.dataset.sourceMode = payload.liveUfcStats
        ? 'live'
        : (payload.liveCareerFallback || payload.liveUfcProfile ? 'live-profile' : 'verified-cache');
      input.dataset.sourceFetchedAt = payload.liveUfcStats
        ? (payload.fetchedAt || '')
        : (fighter.statsBuiltAt || fighter.checkedAt || '');
      input.dataset.latestBoutDate = payload.profile?.latestBoutDate ||
        fighter.latestBoutDate || fighter.stats?.sample?.latestBoutDate || '';
      input.dataset.sourceUrl = payload.liveUfcStats
        ? (payload.sourceUrl || fighter.sourceUrl || '')
        : (fighter.sourceUrl || payload.sourceUrl || '');
      const sourceState = sourceStateForFighter(fighter,payload);
      setLookupStatus(input,sourceState.state,sourceState.text);
    } catch (error) {
      if (writerFighterSelections.get(input) !== selection) return;
      input.dataset.sourceMode = 'verified-cache';
      input.dataset.sourceFetchedAt = fighter.statsBuiltAt || fighter.checkedAt || '';
      input.dataset.latestBoutDate = fighter.latestBoutDate || fighter.stats?.sample?.latestBoutDate || fighter.history?.[0]?.date || '';
      const fallbackState = cachedSourceStateForFighter(fighter);
      setLookupStatus(input,fallbackState.state,'Verified stats loaded · live refresh unavailable · ' + fallbackState.text);
    }
  }

  function installWriterFighterLookup(input, type, side) {
    if (!input || input.dataset.lookupReady === 'true') return;
    const dialog = type === 'stats'
      ? app.querySelector('[data-stats-dialog]')
      : app.querySelector('[data-tale-dialog]');
    const menu = lookupMenuElement(input);
    if (!dialog || !menu) return;
    input.dataset.lookupReady = 'true';
    input.autocomplete = 'off';
    let matches = [];

    const render = async () => {
      const query = input.value.trim();
      if (query.length < 2) { menu.hidden = true; menu.replaceChildren(); return; }
      try {
        const directory = await loadWriterFighterDirectory();
        matches = writerFighterMatches(directory,query);
        menu.replaceChildren(...matches.map((fighter,index) => {
          const option = document.createElement('div');
          option.className = 'writer-fighter-suggestion';
          option.setAttribute('role','option');
          option.dataset.index = String(index);
          option.innerHTML = '<strong>' + escapeHtml(fighter.name) + '</strong><span>' +
            escapeHtml([fighter.nickname,fighter.division,fighter.rank ? '#' + fighter.rank : '',fighter.record || (fighter.ufcRecord ? 'UFC ' + fighter.ufcRecord : '')].filter(Boolean).join(' · ')) +
            '</span>';
          return option;
        }));
        menu.hidden = !matches.length;
      } catch {
        menu.hidden = true;
        setLookupStatus(input,'warning','Fighter directory could not be loaded. Manual entry still works.');
      }
    };

    input.addEventListener('input',() => {
      writerFighterSelections.delete(input);
      delete input.dataset.fighterId;
      delete input.dataset.ufcStatsId;
      delete input.dataset.sourceMode;
      delete input.dataset.bookingDate;
      if (type === 'tale') {
        delete dialog.dataset['taleQuality'+side.toUpperCase()];
        const recordInput=dialog.querySelector('[data-tale-opponents-record="' + side + '"]');
        const pctInput=dialog.querySelector('[data-tale-opponents-pct="' + side + '"]');
        if (recordInput) {
          recordInput.value='';
          delete recordInput.dataset.autoOpponentValue;
          delete recordInput.dataset.opponentStrengthRequest;
        }
        if (pctInput) {
          pctInput.value='';
          delete pctInput.dataset.autoOpponentValue;
          delete pctInput.dataset.opponentStrengthRequest;
        }
      }
      setLookupStatus(input,'','');
      render();
    });
    input.addEventListener('focus',render);
    input.addEventListener('keydown',event => {
      if (event.key === 'Escape') menu.hidden = true;
      if (event.key === 'Enter' && !menu.hidden && matches[0]) {
        event.preventDefault();
        const same = matches.filter(f => normalizeFighterLookup(f.name) === normalizeFighterLookup(matches[0].name));
        if (same.length > 1 || matches[0].ambiguousName) {
          setLookupStatus(input,'warning','Choose the correct fighter from the list.');
          return;
        }
        menu.hidden = true;
        selectWriterFighter(input,matches[0],type,side);
      }
    });
    menu.addEventListener('pointerdown',event => {
      const option = event.target.closest('.writer-fighter-suggestion');
      if (!option) return;
      event.preventDefault();
      const fighter = matches[Number(option.dataset.index)];
      if (!fighter) return;
      menu.hidden = true;
      selectWriterFighter(input,fighter,type,side);
    });
    input.addEventListener('blur',() => window.setTimeout(() => { menu.hidden = true; },120));
    input.addEventListener('change',async () => {
      if (input.dataset.fighterId) return;
      try {
        const directory = await loadWriterFighterDirectory();
        const exact = directory.fighters.filter(fighter => normalizeFighterLookup(fighter.name) === normalizeFighterLookup(input.value));
        if (exact.length === 1 && !exact[0].ambiguousName) selectWriterFighter(input,exact[0],type,side);
        else if (exact.length) setLookupStatus(input,'warning','Choose the correct fighter from the list.');
      } catch {}
    });
  }

  async function resolveNearestMatchupLookups(dialog,type) {
    if (!dialog) return;
    try {
      const directory = await loadWriterFighterDirectory();
      for (const side of ['a','b']) {
        const input = type === 'stats'
          ? dialog.querySelector('[data-stats-fighter="' + side + '"]')
          : dialog.querySelector(side === 'a' ? '[data-tale-a]' : '[data-tale-b]');
        if (!input?.value || input.dataset.fighterId) continue;
        const normalized = normalizeFighterLookup(input.value);
        const fighters = directory.fighters.filter(item => normalizeFighterLookup(item.name) === normalized);
        if (fighters.length === 1 && !fighters[0].ambiguousName) selectWriterFighter(input,fighters[0],type,side);
        else if (fighters.length) setLookupStatus(input,'warning','Choose the correct fighter from the list.');
      }
    } catch {}
  }

  function structuredSection(type, config, inner) {
    return '<section class="article-html-visual" data-writer-block="' + type + '" data-writer-config="' +
      encodedStructuredConfig(config) + '">\n' + inner + '\n</section>';
  }


  const writerComparisonGraphics = createWriterComparisonGraphics(escapeHtml);

  function buildStatsVisual(config) {
    const rows = normalizeComparisonRows(config.rows, statsDefaultRowLabels);
    return structuredSection('stats', config, writerComparisonGraphics.stats(config, rows));
  }

  function buildTaleVisual(config) {
    config = normalizeTaleConfig(config);
    const recent = fighter => normalizeRecentRows(fighter.recent).map(row => ({ ...row, display: recentDisplayDetail(row) }));
    return structuredSection('tale', config, writerComparisonGraphics.tale(
      config, normalizeComparisonRows(config.rows, taleDefaultRowLabels), recent(config.a), recent(config.b)
    ));
  }

  function buildPickVisual(config) {
    return structuredSection('pick', config, writerComparisonGraphics.pick(config));
  }

  function saveStructuredBlock(type, label, code) {
    const insertingNewBlock = !(editingStructuredBlockId && htmlBlocks.has(editingStructuredBlockId));
    if (!insertingNewBlock) {
      const block = htmlBlocks.get(editingStructuredBlockId);
      block.label = label;
      block.code = code;
      htmlBlocks.set(editingStructuredBlockId, block);
      replaceHtmlToken(editingStructuredBlockId, htmlBlockToken(block));
      syncCrepeGraphic(editingStructuredBlockId);
    } else if (crepeSession || pendingCrepeInsertion) {
      if (!commitCrepeInsertion(type,label,code)) return false;
    } else {
      const id = htmlBlockId();
      const block = { id, label, code };
      htmlBlocks.set(id, block);
      insertBlock(htmlBlockToken(block), { preserveScroll: true });
    }
    editingStructuredBlockId = '';
    if (insertingNewBlock) setHtmlBlockPanel(false);
    renderHtmlBlockRail();
    scheduleAutosave();
    updatePreview();
    return true;
  }

  function taleImagePreview(side, localUrl = '') {
    const dialog = app.querySelector('[data-tale-dialog]');
    if (!dialog) return;
    const path = dialog.querySelector('[data-tale-image-path="' + side + '"]')?.value.trim() || '';
    const drop = dialog.querySelector('[data-tale-image-drop="' + side + '"]');
    const image = dialog.querySelector('[data-tale-image-preview="' + side + '"]');
    const empty = dialog.querySelector('[data-tale-image-empty="' + side + '"]');
    if (!drop || !image || !empty) return;
    const x = Number(dialog.querySelector('[data-tale-image-x="' + side + '"]')?.value || 50);
    const y = Number(dialog.querySelector('[data-tale-image-y="' + side + '"]')?.value || 50);
    const zoom = Number(dialog.querySelector('[data-tale-image-zoom="' + side + '"]')?.value || 100);
    const src = localUrl || (path ? writerPreviewAssetUrl(path) : '');
    image.hidden = !src;
    empty.hidden = Boolean(src);
    image.dataset.portraitX = String(x);
    image.dataset.portraitY = String(y);
    image.dataset.portraitZoom = String(Math.max(100,zoom||100));
    if (src) {
      const nextSrc = new URL(src,location.href).href;
      if (image.src !== nextSrc) {
        drop.classList.remove('portrait-canvas-ready');
        image.src = src;
      }
      window.MatlockPortraitCrop?.render?.(image,{x,y,zoom:Math.max(100,zoom||100),frame:drop});
    } else {
      image.removeAttribute('src');
      drop.classList.remove('portrait-canvas-ready');
      drop.querySelector(':scope > canvas.matlock-portrait-canvas')?.remove();
    }
  }

  function resetStatsDialog(config = {}) {
    const dialog=app.querySelector('[data-stats-dialog]');
    dialog.querySelector('[data-stats-fighter="a"]').value=config.fighterA||'';
    dialog.querySelector('[data-stats-fighter="b"]').value=config.fighterB||'';
    ['a','b'].forEach(side=>{ dialog.querySelector('[data-stats-meta-rank="'+side+'"]').value=side==='a'?(config.rankA||''):(config.rankB||''); });
    ['a','b'].forEach(side => {
      const input=dialog.querySelector('[data-stats-fighter="'+side+'"]');
      writerFighterSelections.delete(input);
      const source=side==='a'?(config.sourceA||{}):(config.sourceB||{});
      for (const key of ['fighterId','ufcStatsId','sourceMode','sourceFetchedAt','latestBoutDate','bookingDate','sourceUrl']) delete input.dataset[key];
      if (source.fighterId) input.dataset.fighterId=source.fighterId;
      if (source.ufcStatsId) input.dataset.ufcStatsId=source.ufcStatsId;
      if (source.mode) input.dataset.sourceMode=source.mode;
      if (source.fetchedAt) input.dataset.sourceFetchedAt=source.fetchedAt;
      if (source.latestBoutDate) input.dataset.latestBoutDate=source.latestBoutDate;
      if (source.bookingDate) input.dataset.bookingDate=source.bookingDate;
      if (source.sourceUrl) input.dataset.sourceUrl=source.sourceUrl;
      setLookupStatus(input,'','');
    });
    renderComparisonRows(dialog.querySelector('[data-stats-row-list]'),config.rows,statsDefaultRowLabels);
    refreshStatsNameHeaders(dialog);
  }

  function resetPickDialog(config = {}) {
    const dialog = app.querySelector('[data-pick-dialog]');
    dialog.querySelector('[data-pick-fighter]').value = config.fighter || '';
    dialog.querySelector('[data-pick-method]').value = config.method || '';
    dialog.querySelector('[data-pick-round]').value = config.round || '';
    dialog.querySelector('[data-pick-note]').value = config.note || '';
    const officialResult = dialog.querySelector('[data-pick-official-result]');
    const outcome = dialog.querySelector('[data-pick-outcome]');
    if (officialResult) officialResult.value = config.officialResult || '';
    if (outcome) outcome.value = config.outcome || '';
  }

  function cleanManagedMatchupHeading(value) {
    return String(value || '')
      .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1')
      .replace(/[*_]/g, '')
      .replace(/\s+#+\s*$/, '')
      .trim();
  }

  function collectManagedPickRows() {
    const rows = [];
    let matchup = '';
    String(bodyEditor.value || '').split(/\r?\n/).forEach(line => {
      const heading = line.match(/^#{2,4}\s+(.+?)\s*$/);
      if (heading) matchup = cleanManagedMatchupHeading(heading[1]);

      const token = htmlTokenMatch(line);
      if (!token) return;
      const id = token[1];
      const block = htmlBlocks.get(id);
      const meta = structuredMeta(block?.code);
      if (!meta || meta.type !== 'pick') return;
      rows.push({
        id,
        matchup: matchup || String(meta.config?.matchup || '').trim() || 'Fight',
        config: meta.config || {}
      });
    });
    return rows;
  }


  function renderWriterMatchups() {
    const dialog = app.querySelector('[data-matchups-dialog]');
    const list = dialog?.querySelector('[data-matchups-list]');
    if (!list) return [];
    const fights = collectWriterMatchups(bodyEditor.value, id => {
      const block = htmlBlocks.get(id);
      return block ? (structuredMeta(block.code)?.type || 'html') : 'missing';
    });
    const references = htmlVisualTokenRefs(bodyEditor.value);
    const counts = new Map();
    for (const ref of references) counts.set(ref.id, (counts.get(ref.id) || 0) + 1);
    const labels = { tale: 'Tale of the Tape', stats: 'Stats', pick: 'Pick' };
    const buttonClass = 'writer-button writer-button-subtle writer-button-small';
    list.innerHTML = fights.length ? fights.map((fight, index) => {
      const tools = ['tale','stats','pick'].map(type => {
        const blocks = fight.blocks.filter(block => block.type === type);
        if (!blocks.length) {
          if (fight.blocks.some(block => block.type === 'missing')) return '';
          return '<button type="button" class="' + buttonClass + '" data-matchup-action="add" data-matchup-type="' + type + '">Add ' + labels[type] + '</button>';
        }
        return blocks.map((block, n) => {
          const shared = counts.get(block.id) !== 1;
          return '<button type="button" class="' + buttonClass + '" data-matchup-action="edit" data-matchup-block="' + escapeHtml(block.id) + '"' +
            (shared ? ' disabled title="Shared visual: resolve duplicate references first"' : '') + '>Edit ' + labels[type] +
            (blocks.length > 1 ? ' ' + (n + 1) : '') + '</button>';
        }).join('');
      }).join('');
      const missing = fight.blocks.some(block => block.type === 'missing');
      return '<section class="writer-matchup-row" data-matchup-index="' + index + '">' +
        '<div class="writer-matchup-heading"><strong>' + escapeHtml(fight.title) + '</strong>' +
        '<button type="button" class="' + buttonClass + '" data-matchup-action="jump">Edit text</button></div>' +
        '<div class="writer-matchup-tools">' + tools + '</div>' +
        (missing ? '<small>Recover missing visual source before adding graphics.</small>' : '') + '</section>';
    }).join('') : '<p class="writer-dialog-note">No fight headings found. Use a heading such as “## Fighter A vs. Fighter B”.</p>';
    dialog.querySelector('[data-matchups-summary]').textContent = fights.length + (fights.length === 1 ? ' fight' : ' fights');
    return fights;
  }

  function openWriterMatchups() {
    const dialog = app.querySelector('[data-matchups-dialog]');
    if (!dialog) return;
    renderWriterMatchups();
    dialog.showModal();
  }

  function handleWriterMatchupAction(event) {
    const button = event.target.closest('[data-matchup-action]');
    if (!button || button.disabled) return;
    const row = button.closest('[data-matchup-index]');
    const dialog = app.querySelector('[data-matchups-dialog]');
    // Re-read the current draft, not a second saved matchup list.
    const fights = collectWriterMatchups(bodyEditor.value, id => {
      const block = htmlBlocks.get(id);
      return block ? (structuredMeta(block.code)?.type || 'html') : 'missing';
    });
    const fight = fights[Number(row?.dataset.matchupIndex)];
    if (!fight || !dialog) return;
    const action = button.dataset.matchupAction;
    const type = button.dataset.matchupType;
    if (action === 'edit') {
      const id = button.dataset.matchupBlock;
      if (!fight.blocks.some(block => block.id === id) || htmlVisualTokenRefs(bodyEditor.value).filter(ref => ref.id === id).length !== 1) {
        renderWriterMatchups();
        return;
      }
      dialog.close();
      openHtmlBlockById(id);
      return;
    }
    if (action !== 'jump' && !(action === 'add' && ['tale','stats','pick'].includes(type))) return;
    if (action === 'add' && fight.blocks.some(block => block.type === type || block.type === 'missing')) {
      renderWriterMatchups();
      return;
    }
    const cursor = action === 'jump' ? fight.start : writerMatchupInsertionPoint(bodyEditor.value, fight, type);
    dialog.close();
    // Return to the existing full article editor, including when preview-only mode was selected.
    if (workspace.dataset.viewMode === 'preview') app.querySelector('[data-view="split"]')?.click();
    bodyEditor.focus();
    bodyEditor.setSelectionRange(cursor, cursor);
    if (action === 'jump') {
      const ratio = cursor / Math.max(1, bodyEditor.value.length);
      bodyEditor.scrollTop = ratio * Math.max(0, bodyEditor.scrollHeight - bodyEditor.clientHeight);
      return;
    }
    openTool(type === 'pick' ? 'prediction' : type);
  }

  function renderPicksManager() {
    const dialog = app.querySelector('[data-picks-manager-dialog]');
    const list = dialog?.querySelector('[data-picks-manager-list]');
    const summary = dialog?.querySelector('[data-picks-manager-summary]');
    if (!dialog || !list || !summary) return [];

    const rows = collectManagedPickRows();
    const graded = rows.filter(row => ['correct','incorrect'].includes(String(row.config?.outcome || '')));
    const correct = graded.filter(row => row.config.outcome === 'correct').length;
    summary.innerHTML = rows.length
      ? '<strong>' + rows.length + ' picks</strong><span>' + graded.length + ' graded · ' + correct + ' correct</span>'
      : '<strong>No picks found</strong><span>Add Matlock pick blocks to the article first.</span>';

    list.innerHTML = rows.map((row, index) => {
      const cfg = row.config || {};
      const pickDetail = [cfg.method, cfg.round].filter(Boolean).join(' · ');
      return '<section class="writer-picks-manager-row" data-picks-manager-row="' + escapeHtml(row.id) + '">' +
        '<div class="writer-picks-manager-row-head"><span>Fight ' + (index + 1) + '</span><strong>' + escapeHtml(row.matchup) + '</strong></div>' +
        '<div class="writer-picks-manager-pick"><small>Your pick</small><strong>' + escapeHtml(cfg.fighter || '—') + '</strong>' +
          (pickDetail ? '<span>' + escapeHtml(pickDetail) + '</span>' : '') + '</div>' +
        '<label class="writer-field writer-picks-manager-result"><span>Official result</span><input type="text" data-picks-manager-result value="' + escapeHtml(cfg.officialResult || '') + '" placeholder="Winner · Method R#"></label>' +
        '<label class="writer-field writer-picks-manager-status"><span>Status</span><select data-picks-manager-outcome>' +
          '<option value=""' + (!cfg.outcome ? ' selected' : '') + '>Pending</option>' +
          '<option value="correct"' + (cfg.outcome === 'correct' ? ' selected' : '') + '>Correct</option>' +
          '<option value="incorrect"' + (cfg.outcome === 'incorrect' ? ' selected' : '') + '>Incorrect</option>' +
          '<option value="void"' + (cfg.outcome === 'void' ? ' selected' : '') + '>No contest / void</option>' +
        '</select></label>' +
      '</section>';
    }).join('');

    return rows;
  }

  function openPicksManager() {
    const dialog = app.querySelector('[data-picks-manager-dialog]');
    if (!dialog) return;
    renderPicksManager();
    dialog.showModal();
  }

  function savePicksManager() {
    const dialog = app.querySelector('[data-picks-manager-dialog]');
    if (!dialog) return;
    const rows = collectManagedPickRows();
    let changed = 0;

    rows.forEach(row => {
      const editorRow = dialog.querySelector('[data-picks-manager-row="' + CSS.escape(row.id) + '"]');
      const block = htmlBlocks.get(row.id);
      if (!editorRow || !block) return;
      const meta = structuredMeta(block.code);
      if (!meta || meta.type !== 'pick') return;

      const config = {
        ...meta.config,
        officialResult: editorRow.querySelector('[data-picks-manager-result]')?.value.trim() || '',
        outcome: editorRow.querySelector('[data-picks-manager-outcome]')?.value || ''
      };
      block.code = buildPickVisual(config);
      block.label = 'Pick · ' + (config.fighter || 'Fighter');
      htmlBlocks.set(row.id, block);
      changed++;
    });

    renderHtmlBlockRail();
    bodyEditor.dispatchEvent(new Event('input', { bubbles:true }));
    dialog.close();
    showToast(changed ? 'Picks and results updated.' : 'No picks to update.');
  }

  function resetTaleDialog(config = {}) {
    const dialog=app.querySelector('[data-tale-dialog]');
    const a=config.a||{}, b=config.b||{};
    dialog.querySelector('[data-tale-a]').value=a.name||'';
    dialog.querySelector('[data-tale-b]').value=b.name||'';
    ['a','b'].forEach(side => {
      const input=dialog.querySelector(side==='a'?'[data-tale-a]':'[data-tale-b]');
      writerFighterSelections.delete(input);
      const fighter=side==='a'?a:b;
      const source=fighter.source||{};
      for (const key of ['fighterId','ufcStatsId','sourceMode','sourceFetchedAt','latestBoutDate','bookingDate','sourceUrl']) delete input.dataset[key];
      if (source.fighterId) input.dataset.fighterId=source.fighterId;
      if (source.ufcStatsId) input.dataset.ufcStatsId=source.ufcStatsId;
      if (source.mode) input.dataset.sourceMode=source.mode;
      if (source.fetchedAt) input.dataset.sourceFetchedAt=source.fetchedAt;
      if (source.latestBoutDate) input.dataset.latestBoutDate=source.latestBoutDate;
      if (source.bookingDate||config.eventDate) input.dataset.bookingDate=source.bookingDate||config.eventDate;
      if (source.sourceUrl) input.dataset.sourceUrl=source.sourceUrl;
      setLookupStatus(input,'','');
    });
    ['a','b'].forEach(side=>{
      const fighter=side==='a'?a:b;
      dialog.querySelector('[data-tale-division="'+side+'"]').value=fighter.division||'';
      dialog.querySelector('[data-tale-meta-rank="'+side+'"]').value=fighter.rank||'';
      dialog.querySelector('[data-tale-odds="'+side+'"]').value=fighter.odds||'';
      dialog.querySelector('[data-tale-last5="'+side+'"]').value=fighter.last5||'';
      const portrait=normalizeTalePortrait(fighter);
      dialog.querySelector('[data-tale-image-path="'+side+'"]').value=fighter.image||'';
      dialog.querySelector('[data-tale-image-x="'+side+'"]').value=portrait.x;
      dialog.querySelector('[data-tale-image-y="'+side+'"]').value=portrait.y;
      dialog.querySelector('[data-tale-image-zoom="'+side+'"]').value=portrait.zoom;
      const opponentsRecordInput=dialog.querySelector('[data-tale-opponents-record="'+side+'"]');
      const opponentsPctInput=dialog.querySelector('[data-tale-opponents-pct="'+side+'"]');
      opponentsRecordInput.value=fighter.opponentsRecord||'';
      opponentsPctInput.value=fighter.opponentsPct||'';
      if(fighter.opponentQuality?.complete) dialog.dataset['taleQuality'+side.toUpperCase()]=JSON.stringify(fighter.opponentQuality);
      else delete dialog.dataset['taleQuality'+side.toUpperCase()];
      delete opponentsRecordInput.dataset.autoOpponentValue;
      delete opponentsRecordInput.dataset.opponentStrengthRequest;
      delete opponentsPctInput.dataset.autoOpponentValue;
      delete opponentsPctInput.dataset.opponentStrengthRequest;
      renderRecentRows(dialog.querySelector('[data-tale-form-list="'+side+'"]'),fighter.recent);
      taleImagePreview(side);
    });
    renderComparisonRows(dialog.querySelector('[data-tale-row-list]'),config.rows,taleDefaultRowLabels);
    refreshTaleNameHeaders(dialog);
  }

  function openStructuredBlockById(id) {
    const block = htmlBlocks.get(id);
    const meta = structuredMeta(block?.code);
    if (!meta) return false;
    pendingCrepeInsertion = null;
    editingStructuredBlockId = id;
    if (meta.type === 'stats') {
      resetStatsDialog(meta.config);
      const dialog = app.querySelector('[data-stats-dialog]');
      dialog.showModal();
      resolveNearestMatchupLookups(dialog,'stats');
      return true;
    }
    if (meta.type === 'tale') {
      resetTaleDialog(meta.config);
      const dialog = app.querySelector('[data-tale-dialog]');
      dialog.showModal();
      resolveNearestMatchupLookups(dialog,'tale');
      return true;
    }
    if (meta.type === 'pick') {
      resetPickDialog(meta.config);
      app.querySelector('[data-pick-dialog]').showModal();
      return true;
    }
    return false;
  }

  function openTool(type) {
    if ((crepeStructuredTools.has(type) || crepeMediaTools.has(type)) && !prepareCrepeInsertion(type)) return;
    if (type === 'link' || type === 'citation') {
      linkMode = type;
      const dialog = app.querySelector('[data-link-dialog]');
      dialog.querySelector('[data-link-dialog-title]').textContent = type === 'citation' ? 'Add source' : 'Add link';
      dialog.querySelector('[data-link-label]').value = bodyEditor.value.slice(bodyEditor.selectionStart, bodyEditor.selectionEnd) || (type === 'citation' ? 'Source' : '');
      dialog.querySelector('[data-link-url]').value = '';
      dialog.showModal();
      dialog.querySelector('[data-link-url]').focus();
      return;
    }
    if (type === 'html') {
      openHtmlDialog();
      return;
    }
    if (type === 'stats') {
      editingStructuredBlockId = '';
      resetStatsDialog();
      const dialog = app.querySelector('[data-stats-dialog]');
      applyNearestMatchup(dialog, 'stats');
      dialog.showModal();
      resolveNearestMatchupLookups(dialog,'stats');
      return;
    }
    if (type === 'tale') {
      editingStructuredBlockId = '';
      resetTaleDialog();
      const dialog = app.querySelector('[data-tale-dialog]');
      applyNearestMatchup(dialog, 'tale');
      dialog.showModal();
      resolveNearestMatchupLookups(dialog,'tale');
      return;
    }
    if (type === 'prediction') {
      editingStructuredBlockId = '';
      resetPickDialog();
      app.querySelector('[data-pick-dialog]').showModal();
      return;
    }
    if (type === 'matchups') {
      openWriterMatchups();
      return;
    }
    if (type === 'picks-manager') {
      openPicksManager();
      return;
    }
    const map = {
      image: '[data-image-dialog]', video: '[data-video-dialog]', youtube: '[data-youtube-dialog]', x: '[data-x-dialog]'
    };
    const dialog = app.querySelector(map[type]);
    if (dialog) {
      if (type === 'image') syncInlineImagePlacementControls(dialog);
      dialog.showModal();
    }
  }

  function syncInlineImagePlacementControls(dialog = app.querySelector('[data-image-dialog]')) {
    if (!dialog) return;
    const flow = dialog.querySelector('[data-inline-image-flow]');
    const align = dialog.querySelector('[data-inline-image-align]');
    const width = dialog.querySelector('[data-inline-image-width]');
    if (!flow || !align || !width) return;

    const wrap = flow.value === 'wrap';
    const center = align.querySelector('option[value="center"]');
    const full = width.querySelector('option[value="full"]');
    if (center) center.disabled = wrap;
    if (full) full.disabled = wrap;
    if (wrap && align.value === 'center') align.value = 'left';
    if (wrap && width.value === 'full') width.value = 'medium';
  }

  function mediaBlockId() {
    return 'media-' + htmlBlockId();
  }

  function mediaWidthValue(value, flow = 'break') {
    const presets = { small:35, medium:50, large:70, full:100 };
    const parsed = typeof value === 'number' ? value : (presets[value] || Number.parseFloat(value));
    const fallback = flow === 'wrap' ? 50 : 100;
    const max = flow === 'wrap' ? 60 : 100;
    return Math.max(25, Math.min(max, Number.isFinite(parsed) ? parsed : fallback));
  }

  function inlineImageMarkup(url, alt = '', options = {}) {
    const flow = options.flow === 'wrap' ? 'wrap' : 'break';
    let align = ['left','center','right'].includes(options.align) ? options.align : 'center';
    let width = ['small','medium','large','full'].includes(options.width) ? options.width : 'full';
    if (flow === 'wrap' && align === 'center') align = 'left';
    if (flow === 'wrap' && width === 'full') width = 'medium';

    const src = safeUrl(url);
    const caption = String(options.caption || '').trim();
    const mediaId = mediaBlockId();
    const widthPercent = mediaWidthValue(width, flow);
    const classes = [
      'article-inline-image',
      'article-inline-image--' + flow,
      'article-inline-image--' + align,
      'article-inline-image--' + width
    ].join(' ');

    return [
      '<figure class="' + classes + '" data-writer-media-id="' + mediaId + '" data-media-flow="' + flow + '" data-media-align="' + align + '" data-media-width="' + widthPercent + '" style="--media-width:' + widthPercent + '%;">',
      '  <img src="' + escapeHtml(src) + '" alt="' + escapeHtml(alt) + '" loading="lazy">',
      caption ? '  <figcaption>' + escapeHtml(caption) + '</figcaption>' : '',
      '</figure>'
    ].filter(Boolean).join('\n');
  }

  function inlineVideoMarkup(url, caption = '', options = {}) {
    const src = safeUrl(url);
    if (!src || src === '#') return '';
    const cleanCaption = String(caption || '').trim();
    const label = cleanCaption || 'Article video';
    const flow = options.flow === 'wrap' ? 'wrap' : 'break';
    let align = ['left','center','right'].includes(options.align) ? options.align : 'center';
    if (flow === 'wrap' && align === 'center') align = 'left';
    const widthPercent = mediaWidthValue(options.width || (flow === 'wrap' ? 50 : 100), flow);
    const mediaId = mediaBlockId();
    const classes = [
      'article-inline-video',
      'article-inline-video--' + flow,
      'article-inline-video--' + align
    ].join(' ');

    return [
      '<figure class="' + classes + '" data-writer-media-id="' + mediaId + '" data-media-flow="' + flow + '" data-media-align="' + align + '" data-media-width="' + widthPercent + '" style="--media-width:' + widthPercent + '%;">',
      '  <div class="article-inline-video-stage">',
      '    <video loop muted playsinline preload="none" src="' + escapeHtml(src) + '" aria-label="' + escapeHtml(label) + '"></video>',
      '  </div>',
      cleanCaption ? '  <figcaption>' + escapeHtml(cleanCaption) + '</figcaption>' : '',
      '</figure>'
    ].filter(Boolean).join('\n');
  }

  // Existing figures already carry canonical layout and media identity.
  // Read and edit them in an inert template, preserving unchanged properties,
  // including linked credit markup, media IDs and unknown attributes.
  function existingMediaProperties(raw,kind) {
    const template=document.createElement('template');
    template.innerHTML=String(raw||'');
    const figure=template.content.firstElementChild;
    if(!['image','video'].includes(kind)||!figure?.matches('figure.article-inline-'+kind)||
       template.content.children.length!==1)throw new Error('Unsupported media properties.');
    const target=kind==='image'?figure.querySelector(':scope > img'):figure.querySelector(':scope > .article-inline-video-stage > video');
    if(!target)throw new Error('Media source is missing.');
    const titleAttr=kind==='image'?'alt':'aria-label';
    return {figure,target,titleAttr,captionNode:figure.querySelector(':scope > figcaption'),
      url:target.getAttribute('src')||'',title:target.getAttribute(titleAttr)||'',
      caption:figure.querySelector(':scope > figcaption')?.textContent||'',layout:readPreviewMediaLayout(figure)};
  }
  function editExistingMediaMarkup(raw,kind,changes) {
    const old=existingMediaProperties(raw,kind);
    const next={url:String(changes.url||'').trim(),title:String(changes.title||''),
      caption:String(changes.caption||''),layout:{
        flow:changes.flow==='wrap'?'wrap':'break',
        align:['left','center','right'].includes(changes.align)?changes.align:'center',
        width:mediaWidthValue(changes.width,changes.flow)
      }};
    if(next.layout.flow==='wrap'&&next.layout.align==='center')next.layout.align='left';
    // Reuse canonical media layout calculations; never invent a separate
    // visual-editor width, wrap rule or identity.
    const layoutChanged=JSON.stringify(old.layout)!==JSON.stringify(next.layout);
    if(!layoutChanged&&old.url===next.url&&old.title===next.title&&old.caption===next.caption)return raw;
    if(!next.url)throw new Error('Enter an image or video URL.');
    if(layoutChanged){
      applyPreviewMediaLayout(old.figure,next.layout);
      if(!old.figure.dataset.writerMediaId)old.figure.dataset.writerMediaId=mediaBlockId();
    }
    if(old.url!==next.url)old.target.setAttribute('src',next.url);
    if(old.title!==next.title)old.target.setAttribute(old.titleAttr,next.title);
    if(old.caption!==next.caption){
      if(!next.caption)old.captionNode?.remove();
      else{
        const caption=old.captionNode||old.figure.appendChild(document.createElement('figcaption'));
        caption.textContent=next.caption;
      }
    }
    return old.figure.outerHTML;
  }

  const videoMediaBase = String(app.dataset.mediaBase || authBase).replace(/\/$/, '');
  let videoMediaSession = null;
  let videoMediaSessionRequest = null;
  const VIDEO_CHUNK_BYTES = videoMediaBase === authBase ? 1_800_000 : 3_500_000;
  const VIDEO_STATUS_POLL_MS = 1500;
  const VIDEO_STATUS_TIMEOUT_MS = 35 * 60 * 1000;
  // Netlify background jobs can run for 15 minutes; never restart an active job at minute 6.
  const VIDEO_STALE_STATUS_MS = 16 * 60 * 1000;
  const VIDEO_RESUME_KEY = 'matlock-writer:video-upload-resume-v1';

  const VIDEO_DIAG_KEY = 'matlock-writer:video-upload-diagnostics-v1';
  let activeVideoDiagnosticId = '';
  let videoDiagnosticSelection = '';

  // Diagnostic history intentionally stores no credentials, cookies or file bytes.
  function videoDiagnosticRecords() {
    try {
      const records = JSON.parse(window.localStorage.getItem(VIDEO_DIAG_KEY) || '[]');
      return Array.isArray(records) ? records.filter(item => item && /^[A-Za-z0-9_-]{12,96}$/.test(item.id || '')).slice(0, 8) : [];
    } catch { return []; }
  }

  function cleanVideoDiagnosticText(value) {
    return String(value || '').replace(/(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]+/g, '[redacted]').slice(0, 500);
  }

  function updateVideoDiagnostic(id, changes = {}) {
    if (!/^[A-Za-z0-9_-]{12,96}$/.test(id || '')) return;
    const records = videoDiagnosticRecords();
    const old = records.find(item => item.id === id) || { id, startedAt: new Date().toISOString(), events: [] };
    const now = new Date().toISOString();
    const stage = changes.stage || old.stage || 'uploading';
    const detail = changes.detail === undefined ? old.detail || '' : cleanVideoDiagnosticText(changes.detail);
    const events = Array.isArray(old.events) ? old.events.slice(-29) : [];
    if (stage !== old.stage || (changes.forceEvent && detail !== old.detail)) {
      events.push({ at: now, stage, detail });
    }
    const entry = {
      ...old, ...changes, stage, detail, events: events.slice(-30),
      updatedAt: now,
      ...(changes.error ? { error: cleanVideoDiagnosticText(changes.error) } : {})
    };
    const remaining = records.filter(item => item.id !== id);
    try { window.localStorage.setItem(VIDEO_DIAG_KEY, JSON.stringify([entry, ...remaining].slice(0, 8))); } catch {}
    renderVideoDiagnostics();
  }

  function videoDiagnosticSelected() {
    const chosenId = app.querySelector('[data-video-history-select]')?.value || activeVideoDiagnosticId;
    const records = videoDiagnosticRecords();
    return records.find(item => item.id === chosenId) || records[0] || null;
  }

  function renderVideoDiagnostics() {
    const section = app.querySelector('[data-video-diagnostics]');
    if (!section) return;
    const select = section.querySelector('[data-video-history-select]');
    const records = videoDiagnosticRecords();
    const preferred = videoDiagnosticSelection || activeVideoDiagnosticId || records[0]?.id || '';
    if (select.options.length !== records.length || [...select.options].some((option, i) => option.value !== records[i]?.id)) {
      select.replaceChildren();
      for (const record of records) {
        const option = document.createElement('option');
        option.value = record.id;
        option.textContent = (record.fileName || record.assetName || 'Video') + ' · ' + new Date(record.startedAt).toLocaleString();
        select.append(option);
      }
    }
    select.value = records.some(item => item.id === preferred) ? preferred : (records[0]?.id || '');
    const record = videoDiagnosticSelected();
    if (record && ['error','missing'].includes(record.stage)) {
      section.querySelector('[data-video-history-details]').open = true;
    }
    const state = section.querySelector('[data-video-diag-state]');
    const detail = section.querySelector('[data-video-diag-detail]');
    const stages = [...section.querySelectorAll('[data-video-stages] li')];
    const timeline = section.querySelector('[data-video-history-events]');
    const useButton = section.querySelector('[data-video-use-upload]');
    const checkButton = section.querySelector('[data-video-check-status]');
    const copyButton = section.querySelector('[data-video-copy-diagnostics]');
    const note = section.querySelector('[data-video-recovery-note]');
    checkButton.disabled = !record || videoUploadInFlight;
    copyButton.disabled = !record;
    const stageLabels = { uploading: 'Transferring', verifying: 'Verifying', queued: 'Queued', preparing: 'Verifying', publishing: 'Publishing to GitHub', complete: 'On GitHub', placed: 'Placed in editor', error: 'Failed', missing: 'Not found', checking: 'Checking status' };
    state.textContent = record ? stageLabels[record.stage] || record.stage : 'Ready';
    if (!record) {
      detail.textContent = 'Select a video to start. Transfers and GitHub publishing are tracked separately.';
      note.textContent = 'Select the original file again to resume an unfinished transfer.';
    } else {
      const size = record.fileSize ? (record.fileSize / 1048576).toFixed(1) + ' MiB' : 'Unknown size';
      detail.textContent = (record.fileName || record.assetName || 'Video') + ' · ' + size + ' · ' + (record.detail || record.stage) +
        (record.stage === 'uploading' && Number.isFinite(record.transferPercent) ? ' · ' + Math.round(record.transferPercent) + '% transferred' : '');
      note.textContent = record.stage === 'complete' ? 'The file is on GitHub. Use Place recovered video to add it to this article.'
        : record.stage === 'placed' ? 'Video inserted into the editor. Save the article to keep the change.'
        : record.stage === 'error' ? (record.stagedComplete ? 'All staged parts are present. Choose the original file and Place video to retry publishing without transferring again.' : 'Choose the original file and Place video to check the resumable upload. Temporary parts expire after 24 hours.')
        : record.stage === 'missing' ? 'This server record is unavailable. The original video may need to be uploaded again.'
        : 'Uploading and publishing are separate steps. You can check status or copy this report.';
    }
    const index = !record ? -1 : record.stage === 'uploading' ? 0 : ['verifying','preparing'].includes(record.stage) ? 1
      : ['queued','publishing'].includes(record.stage) ? 2 : ['complete','placed'].includes(record.stage) ? 3
      : record.failureStage === 'verification' ? 1 : 2;
    stages.forEach((el, i) => {
      const status = index < 0 ? 'pending' : record.stage === 'error' || record.stage === 'missing'
        ? i < index ? 'done' : i === index ? 'failed' : 'pending'
        : i < index ? 'done' : i === index ? (record.stage === 'placed' ? 'done' : 'active') : 'pending';
      el.dataset.stageStatus = status;
    });
    useButton.hidden = !(record && ['complete', 'placed'].includes(record.stage) && /^https:\/\/github\.com\/MatlockFT\/Matlock\/releases\/download\//.test(record.url || ''));
    timeline.replaceChildren();
    if (record) {
      const entries = [...(record.events || []), ...(record.serverHistory || []).map(x => ({ at: x.at, stage: x.state, detail: x.description + (x.httpStatus ? ' · HTTP ' + x.httpStatus : '') }))];
      entries.sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
      for (const item of entries.slice(-30)) {
        const li = document.createElement('li');
        const date = new Date(item.at);
        li.textContent = (Number.isFinite(date.getTime()) ? date.toLocaleTimeString() : '--:--') + ' · ' + (item.stage || 'event') + (item.detail ? ' · ' + item.detail : '');
        timeline.append(li);
      }
    }
    if (!timeline.children.length) {
      const li = document.createElement('li');
      li.textContent = 'No upload attempts recorded in this browser.';
      timeline.append(li);
    }
  }

  async function checkVideoDiagnosticStatus() {
    const record = videoDiagnosticSelected();
    if (!record) return;
    if (record.service && record.service !== videoMediaBase) {
      showToast('This upload belongs to a different upload service.');
      return;
    }
    const button = app.querySelector('[data-video-check-status]');
    button.disabled = true;
    try {
      const status = await mediaBridgeFetch('/api/writer/media-status?uploadId=' + encodeURIComponent(record.id));
      updateVideoDiagnostic(record.id, {
        stage: status.state === 'complete' ? 'complete' : status.state === 'processing' ? 'checking' : status.state || 'checking',
        detail: status.error || ('Server status: ' + (status.state || 'processing')),
        error: status.error || '',
        url: status.url || record.url || '',
        stagedComplete: Boolean(status.stagedChunksComplete || status.stagedComplete),
        failureStage: status.failureStage || record.failureStage || '',
        httpStatus: status.httpStatus || record.httpStatus || null,
        serverHistory: Array.isArray(status.history) ? status.history.slice(-25) : record.serverHistory || []
      });
    } catch (error) {
      updateVideoDiagnostic(record.id, { detail: 'Could not check status: ' + error.message, httpStatus: error.status || null, forceEvent: true });
      showToast('Could not check upload status: ' + error.message, 6000);
    } finally {
      button.disabled = false;
      renderVideoDiagnostics();
    }
  }

  async function copyVideoDiagnostics() {
    const record = videoDiagnosticSelected();
    if (!record) return;
    const report = {
      uploadId: record.id, fileName: record.fileName, fileSize: record.fileSize,
      service: record.service, startedAt: record.startedAt, updatedAt: record.updatedAt,
      stage: record.stage, transferPercent: record.transferPercent,
      failureStage: record.failureStage || null, httpStatus: record.httpStatus || null,
      error: record.error || null, detail: record.detail,
      events: record.events || [], serverHistory: record.serverHistory || []
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      showToast('Upload diagnostics copied.');
    } catch { showToast('Clipboard access was blocked.'); }
  }

  function placeRecoveredVideo() {
    const record = videoDiagnosticSelected();
    if (!record || !/^https:\/\/github\.com\/MatlockFT\/Matlock\/releases\/download\//.test(record.url || '')) return;
    if (bodyEditor.value.includes(record.url)) { showToast('This video is already in the editor.'); return; }
    if(!placeWriterMedia('video',inlineVideoMarkup(record.url)))return;
    updateVideoDiagnostic(record.id, { stage: 'placed', detail: 'Recovered video inserted. Save the article.' });
    showToast('Recovered video placed. Save the article to keep it.');
  }


  function videoResumeFingerprint(file) {
    return JSON.stringify({
      session: writerSessionId(),
      service: videoMediaBase,
      name: String(file?.name || ''),
      size: Number(file?.size || 0),
      lastModified: Number(file?.lastModified || 0),
      type: String(file?.type || 'application/octet-stream')
    });
  }

  function readVideoResume(fingerprint) {
    try {
      const value = JSON.parse(window.sessionStorage.getItem(VIDEO_RESUME_KEY) || 'null');
      if (!value || value.fingerprint !== fingerprint || !validResumeUpload(value)) return null;
      return value;
    } catch {
      return null;
    }
  }

  function validResumeUpload(value) {
    return Boolean(
      value && /^[A-Za-z0-9_-]{12,96}$/.test(String(value.uploadId || ''))
      && typeof value.assetName === 'string'
      && Number.isInteger(Number(value.chunkCount))
      && Number(value.chunkCount) > 0
      && Number.isInteger(Number(value.nextChunkIndex))
      && Number(value.nextChunkIndex) >= 0
      && Number(value.nextChunkIndex) <= Number(value.chunkCount)
    );
  }

  function saveVideoResume(value) {
    try {
      window.sessionStorage.setItem(VIDEO_RESUME_KEY, JSON.stringify(value));
    } catch {}
  }

  function clearVideoResume() {
    try { window.sessionStorage.removeItem(VIDEO_RESUME_KEY); } catch {}
  }

  function videoFileInfo(file) {
    if (!file) throw new Error('Choose a video file.');
    const extension = String(file.name || '').match(/\.([A-Za-z0-9]+)$/)?.[1]?.toLowerCase() || '';
    const typeExtension = {
      'video/mp4': 'mp4',
      'video/webm': 'webm',
      'video/x-m4v': 'm4v'
    }[file.type] || '';
    const ext = extension || typeExtension;
    if (!['mp4','webm','m4v'].includes(ext)) throw new Error('Use an MP4, WebM or M4V video.');
    if (file.size >= 2 * 1024 * 1024 * 1024) throw new Error('GitHub Release assets must be smaller than 2 GiB.');
    return { ext };
  }

  function videoUploadName(file) {
    const { ext } = videoFileInfo(file);
    const now = new Date();
    const stamp = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
      '-',
      String(now.getHours()).padStart(2, '0'),
      String(now.getMinutes()).padStart(2, '0'),
      String(now.getSeconds()).padStart(2, '0'),
      '-',
      String(now.getMilliseconds()).padStart(3, '0')
    ].join('');
    const stem = slugify(fields.title.value || file.name.replace(/\.[^.]+$/, '') || 'article').slice(0, 48) || 'article';
    return `${stem}-video-${stamp}.${ext}`;
  }

  function videoProgressElements() {
    const dialog = app.querySelector('[data-video-dialog]');
    return {
      shell: dialog?.querySelector('[data-video-upload-status]') || null,
      progress: dialog?.querySelector('[data-video-upload-progress]') || null,
      label: dialog?.querySelector('[data-video-upload-label]') || null
    };
  }

  function setVideoUploadProgress(percent = 0, label = '') {
    const safePercent = Math.max(0, Math.min(100, Number(percent) || 0));
    const elements = videoProgressElements();
    if (elements.shell) elements.shell.hidden = false;
    const transfer = Math.max(0, Math.min(100, (safePercent - 5) / 70 * 100));
    if (elements.progress) elements.progress.value = transfer;
    if (elements.label) elements.label.textContent = label || `Uploading… ${Math.round(transfer)}%`;
    if (activeVideoDiagnosticId) {
      const stage = /^(Uploading video|Resuming video)/i.test(label) ? 'uploading'
        : /^(Sending video|Queued)/i.test(label) ? 'queued'
        : /^(Preparing GitHub|Publishing video)/i.test(label) ? 'publishing'
        : /^(Publishing was interrupted|Publishing job stopped)/i.test(label) ? 'publishing'
        : /^(Video received|Processing video)/i.test(label) ? 'verifying' : '';
      if (stage) updateVideoDiagnostic(activeVideoDiagnosticId, {
        stage, detail: label, transferPercent: stage === 'uploading' ? transfer : 100
      });
    }
    setSaveState(label || `Uploading video… ${Math.round(transfer)}%`);
  }

  function clearVideoUploadProgress() {
    const elements = videoProgressElements();
    if (elements.shell) elements.shell.hidden = true;
    if (elements.progress) elements.progress.value = 0;
    if (elements.label) elements.label.textContent = 'Preparing upload…';
  }

  function writerSessionId() {
    return isServerSession() ? githubCredential.slice('session:'.length) : '';
  }

  function videoUploadId() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID().replace(/-/g, '');
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`;
  }

  async function delegatedVideoSession(force = false) {
    const writer = writerSessionId();
    if (videoMediaBase === authBase) return writer;
    if (force) videoMediaSession = null;
    if (videoMediaSession?.writer === writer && videoMediaSession.expiresAt > Date.now() + 60000) return videoMediaSession.sessionId;
    if (!videoMediaSessionRequest) {
      videoMediaSessionRequest = (async () => {
        const response = await fetch(authBase + '/api/writer/media-session', {
          method: 'POST', mode: 'cors', cache: 'no-store', headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Writer-Session': writer }, body: JSON.stringify({ renew: force })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          if (response.status === 401) expireGithubConnection();
          const error = new Error(data.error || 'Could not connect the video upload service.'); error.status = response.status; error.uploadServiceUnavailable = true; throw error;
        }
        if (data.mediaBase !== videoMediaBase || !/^mwm_[A-Za-z0-9_-]{48}$/.test(data.sessionId || '') || !(data.expiresAt > Date.now())) throw new Error('Invalid video upload authorization.');
        videoMediaSession = { writer, sessionId: data.sessionId, expiresAt: data.expiresAt };
        return data.sessionId;
      })().finally(() => { videoMediaSessionRequest = null; });
    }
    return videoMediaSessionRequest;
  }

  async function mediaBridgeFetch(path, options = {}, renewed = false) {
    if (!authBase) throw new Error('Writer auth bridge is unavailable.');
    if (!writerSessionId()) throw new Error('Use the normal GitHub sign-in before uploading videos.');
    const session = await delegatedVideoSession();
    if (!session) throw new Error('Use the normal GitHub sign-in before uploading videos.');

    let response;
    try {
      response = await fetch(`${videoMediaBase}${path}`, {
        ...options,
        mode: 'cors',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          'X-Writer-Session': session,
          ...(options.headers || {})
        }
      });
    } catch (cause) {
      const endpoint = String(path || '').split('?')[0];
      const detail = String(cause?.message || cause || 'No response was received.');
      const error = new Error(`The Writer upload service did not return a response for ${endpoint}. Browser detail: ${detail.slice(0, 180)}`);
      error.name = cause?.name || 'NetworkError';
      error.networkError = true;
      error.cause = cause;
      throw error;
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 && videoMediaBase !== authBase && !renewed) {
        await delegatedVideoSession(true);
        return mediaBridgeFetch(path, options, true);
      }
      if (response.status === 401 && videoMediaBase === authBase) expireGithubConnection();
      const error = new Error(data.error || data.message || (videoMediaBase !== authBase ? 'Netlify video uploads are unavailable. Article saving and GitHub sign-in are unaffected.' : `${response.status} ${response.statusText}`));
      error.status = response.status;
      error.endpoint = String(path || '').split('?')[0];
      throw error;
    }
    return data;
  }

  async function uploadVideoChunk(uploadId, file, assetName, index, count) {
    const start = index * VIDEO_CHUNK_BYTES;
    const end = Math.min(file.size, start + VIDEO_CHUNK_BYTES);
    const chunk = file.slice(start, end);
    const headers = {
      'Content-Type': 'application/octet-stream',
      'X-Upload-Id': uploadId,
      'X-Chunk-Index': String(index),
      'X-Chunk-Count': String(count),
      'X-File-Size': String(file.size),
      'X-File-Type': file.type || 'application/octet-stream',
      'X-Asset-Name': assetName
    };

    let lastError = null;
    const retryDelays = [500, 1000, 2000, 4000, 8000, 12000, 16000];
    for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
      try {
        await mediaBridgeFetch('/api/writer/media-chunk', {
          method: 'POST',
          headers,
          body: chunk
        });
        return chunk.size;
      } catch (error) {
        lastError = error;

        // A staged chunk may have committed even when the browser lost the
        // response. Confirm that exact chunk before retrying or abandoning the
        // entire 282 MB upload.
        if (error?.networkError) {
          try {
            const confirmation = await mediaBridgeFetch(
              `/api/writer/media-chunk?uploadId=${encodeURIComponent(uploadId)}&chunkIndex=${index}`
            );
            if (confirmation?.found && Number(confirmation.chunkSize) === chunk.size) {
              return chunk.size;
            }
          } catch {
            // The status check is best-effort. Continue with an idempotent retry.
          }
        }

        const retryable = retryableMediaRequestError(error);
        if (!retryable || attempt >= retryDelays.length) {
          const detail = String(error?.message || error || 'No response was received.');
          const finalError = new Error(
            `The Writer upload service could not confirm video chunk ${index + 1} of ${count} after ${attempt + 1} attempt${attempt === 0 ? '' : 's'}. ${detail}`
          );
          // Preserve transport metadata so the caller can retain staged chunks
          // and resume at this precise chunk rather than deleting the whole file.
          finalError.networkError = Boolean(error?.networkError);
          finalError.uploadServiceUnavailable = Boolean(error?.uploadServiceUnavailable);
          finalError.status = error?.status;
          finalError.cause = error;
          finalError.chunkIndex = index;
          throw finalError;
        }
        await new Promise(resolve => window.setTimeout(resolve, retryDelays[attempt]));
      }
    }
    throw lastError || new Error('Video chunk upload failed.');
  }

  function retryableMediaRequestError(error) {
    if (error?.uploadServiceUnavailable) return false;
    return Boolean(error?.networkError)
      || !Number.isInteger(error?.status)
      || [408, 429, 500, 502, 503, 504].includes(error.status);
  }

  async function finalizeVideoUpload(payload) {
    const delays = [750, 1500, 3000, 5000, 8000];
    let lastError = null;

    for (let attempt = 0; attempt <= delays.length; attempt += 1) {
      try {
        return await mediaBridgeFetch('/api/writer/media-finalize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      } catch (error) {
        lastError = error;
        if (!retryableMediaRequestError(error) || attempt >= delays.length) throw error;

        // The server may have queued the job even when the response was lost.
        // This status check is safe and lets us avoid treating a completed
        // finalization as a failed upload.
        try {
          const status = await mediaBridgeFetch(`/api/writer/media-status?uploadId=${encodeURIComponent(payload.uploadId)}`);
          if (status.state === 'complete' && status.url) {
            return { ok: true, uploadId: payload.uploadId, state: 'complete', url: status.url };
          }
          if (['queued', 'preparing', 'publishing'].includes(status.state)) {
            return { ok: true, uploadId: payload.uploadId, state: status.state };
          }
          if (status.state === 'error' && !status.retryable) {
            const error = new Error(status.error || 'GitHub Release upload failed.');
            error.status = 409;
            throw error;
          }
        } catch (statusError) {
          if (statusError?.message && !retryableMediaRequestError(statusError)) throw statusError;
        }

        setVideoUploadProgress(80, 'Upload received. Reconnecting to confirm publishing…');
        await new Promise(resolve => window.setTimeout(resolve, delays[attempt]));
      }
    }

    throw lastError || new Error('Could not confirm that GitHub accepted the video for publishing.');
  }

  async function waitForVideoRelease(uploadId, retryPayload = null) {
    const started = Date.now();
    let failedPolls = 0;
    let lastPollError = null;

    while (Date.now() - started < VIDEO_STATUS_TIMEOUT_MS) {
      let status;
      try {
        status = await mediaBridgeFetch(`/api/writer/media-status?uploadId=${encodeURIComponent(uploadId)}`);
        failedPolls = 0;
        lastPollError = null;
      } catch (error) {
        if (!retryableMediaRequestError(error)) throw error;
        failedPolls += 1;
        lastPollError = error;
        const wait = Math.min(5000, 750 * (2 ** Math.min(failedPolls - 1, 3)));
        setVideoUploadProgress(84, 'Video received. Connection interrupted while checking GitHub publishing; retrying…');
        await new Promise(resolve => window.setTimeout(resolve, wait));
        continue;
      }

      if (activeVideoDiagnosticId) updateVideoDiagnostic(activeVideoDiagnosticId, {
        stage: status.state === 'complete' ? 'complete' : status.state || 'checking',
        detail: status.error || ('Server status: ' + (status.state || 'processing')),
        error: status.error || '',
        url: status.url || '',
        failureStage: status.failureStage || '',
        httpStatus: status.httpStatus || null,
        stagedComplete: Boolean(status.stagedChunksComplete || status.stagedComplete),
        serverHistory: Array.isArray(status.history) ? status.history.slice(-25) : []
      });
      if (status.state === 'complete' && status.url) return status.url;
      if (status.state === 'error') {
        if (status.retryable && retryPayload) {
          setVideoUploadProgress(82, 'Publishing was interrupted. Retrying the staged video without re-uploading it…');
          await finalizeVideoUpload(retryPayload);
          continue;
        }
        throw new Error(status.error || 'GitHub Release upload failed.');
      }

      const stage = status.state || 'processing';
      const statusUpdatedAt = Date.parse(status.updatedAt || '');
      if (
        retryPayload
        && ['queued', 'preparing', 'publishing'].includes(stage)
        && Number.isFinite(statusUpdatedAt)
        && Date.now() - statusUpdatedAt > VIDEO_STALE_STATUS_MS
      ) {
        setVideoUploadProgress(82, 'Publishing job stopped responding. Restarting from staged video…');
        await finalizeVideoUpload(retryPayload);
        continue;
      }
      if (stage === 'queued') setVideoUploadProgress(82, 'Queued for GitHub Releases…');
      else if (stage === 'preparing') setVideoUploadProgress(86, 'Preparing GitHub Release…');
      else if (stage === 'publishing') setVideoUploadProgress(92, 'Publishing video to GitHub Releases…');
      else if (stage === 'uploading') setVideoUploadProgress(80, 'Video received. Confirming publishing job…');
      else setVideoUploadProgress(84, 'Processing video…');

      await new Promise(resolve => window.setTimeout(resolve, VIDEO_STATUS_POLL_MS));
    }

    if (lastPollError) {
      throw new Error('The video was uploaded, but the Writer could not confirm the GitHub Release result before timing out. Retry status checking before uploading the file again.');
    }
    throw new Error('GitHub Release upload timed out. The video may still be processing; check the media library before uploading it again.');
  }

  async function uploadVideoAsset(file) {
    videoFileInfo(file);
    if (!writerSessionId()) throw new Error('Use the normal GitHub sign-in before uploading videos.');

    const fingerprint = videoResumeFingerprint(file);
    const chunkCount = Math.ceil(file.size / VIDEO_CHUNK_BYTES);
    let resume = readVideoResume(fingerprint);
    if (resume) {
      activeVideoDiagnosticId = resume.uploadId;
      videoDiagnosticSelection = resume.uploadId;
      updateVideoDiagnostic(resume.uploadId, {
        fileName: file.name, fileSize: file.size, service: videoMediaBase,
        stage: 'checking', detail: 'Checking the previous upload checkpoint.'
      });
    }

    if (resume && Number(resume.chunkCount) === chunkCount) {
      // The earlier request may have succeeded even though the browser lost
      // its response. Keep this upload ID and staged prefix across retries.
      let status;
      try {
        status = await mediaBridgeFetch(`/api/writer/media-status?uploadId=${encodeURIComponent(resume.uploadId)}`);
      } catch (error) {
        throw new Error(`Could not check the previous video upload before resuming: ${error.message}`);
      }

      if (status.state === 'complete' && status.url) {
        clearVideoResume();
        return status.url;
      }
      const retryPayload = {
        uploadId: resume.uploadId,
        assetName: resume.assetName,
        chunkCount,
        fileSize: file.size,
        fileType: file.type || 'application/octet-stream'
      };
      if (['queued', 'preparing', 'publishing'].includes(status.state)) {
        const url = await waitForVideoRelease(resume.uploadId, retryPayload);
        clearVideoResume();
        return url;
      }
      if (status.state === 'error' && (status.stagedChunksComplete === true || status.stagedComplete === true)) {
        // Reuse the retained bytes when every staged chunk is present. A
        // non-retryable old status needs an explicit new attempt so the current
        // server diagnostics, rather than a stale browser message, are shown.
        if (!status.retryable) retryPayload.manualRetry = true;
        await finalizeVideoUpload(retryPayload);
        const url = await waitForVideoRelease(resume.uploadId, retryPayload);
        clearVideoResume();
        return url;
      }
      if (status.state === 'error') {
        // Older failures can have a status record after their staged chunks
        // have already been deleted. Do not show that stale error again: clean
        // the old ID and restage from the File selected in this interaction.
        try {
          await mediaBridgeFetch('/api/writer/media-abort', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ uploadId: resume.uploadId, chunkCount })
          });
        } catch {}
        clearVideoResume();
        resume = null;
      }
      if (status.state !== 'uploading') {
        try {
          await mediaBridgeFetch('/api/writer/media-abort', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ uploadId: resume.uploadId, chunkCount })
          });
        } catch {}
        clearVideoResume();
        resume = null;
      } else if (Number(resume.nextChunkIndex) > 0) {
        const priorIndex = Number(resume.nextChunkIndex) - 1;
        const priorChunk = file.slice(
          priorIndex * VIDEO_CHUNK_BYTES,
          Math.min(file.size, (priorIndex + 1) * VIDEO_CHUNK_BYTES)
        );
        try {
          const confirmation = await mediaBridgeFetch(
            `/api/writer/media-chunk?uploadId=${encodeURIComponent(resume.uploadId)}&chunkIndex=${priorIndex}`
          );
          if (!confirmation?.found || Number(confirmation.chunkSize) !== priorChunk.size) {
            throw new Error('The saved upload checkpoint is missing from temporary storage.');
          }
        } catch {
          try {
            await mediaBridgeFetch('/api/writer/media-abort', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ uploadId: resume.uploadId, chunkCount })
            });
          } catch {}
          clearVideoResume();
          resume = null;
        }
      }
    } else if (resume) {
      try {
        await mediaBridgeFetch('/api/writer/media-abort', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uploadId: resume.uploadId, chunkCount: Number(resume.chunkCount) || chunkCount })
        });
      } catch {}
      clearVideoResume();
      resume = null;
    }

    const uploadId = resume?.uploadId || videoUploadId();
    const assetName = resume?.assetName || videoUploadName(file).replace(/[^A-Za-z0-9._-]+/g, '-');
    activeVideoDiagnosticId = uploadId;
    videoDiagnosticSelection = uploadId;
    updateVideoDiagnostic(uploadId, {
      fileName: file.name, fileSize: file.size, assetName, service: videoMediaBase,
      stage: 'uploading', detail: resume ? 'Resuming staged video parts.' : 'Beginning video transfer.'
    });
    const startIndex = resume ? Number(resume.nextChunkIndex) : 0;
    let uploaded = Math.min(file.size, startIndex * VIDEO_CHUNK_BYTES);
    resume = { fingerprint, uploadId, assetName, chunkCount, nextChunkIndex: startIndex };
    saveVideoResume(resume);

    setVideoUploadProgress(
      5 + (uploaded / file.size) * 70,
      startIndex
        ? `Resuming video at part ${startIndex + 1} of ${chunkCount}…`
        : `Uploading video in ${chunkCount} part${chunkCount === 1 ? '' : 's'}…`
    );

    for (let index = startIndex; index < chunkCount; index += 1) {
      // Confirm the first unacknowledged chunk before sending it again. This
      // covers the case where staging succeeded but the response never arrived.
      if (index === startIndex) {
        try {
          const confirmation = await mediaBridgeFetch(
            `/api/writer/media-chunk?uploadId=${encodeURIComponent(uploadId)}&chunkIndex=${index}`
          );
          const expectedSize = file.slice(
            index * VIDEO_CHUNK_BYTES,
            Math.min(file.size, (index + 1) * VIDEO_CHUNK_BYTES)
          ).size;
          if (confirmation?.found && Number(confirmation.chunkSize) === expectedSize) {
            uploaded += expectedSize;
            resume.nextChunkIndex = index + 1;
            saveVideoResume(resume);
            setVideoUploadProgress(
              5 + (uploaded / file.size) * 70,
              `Resuming video… ${Math.round((uploaded / file.size) * 100)}%`
            );
            continue;
          }
        } catch {
          // The retry logic below performs the same check after a lost response.
        }
      }

      try {
        uploaded += await uploadVideoChunk(uploadId, file, assetName, index, chunkCount);
        resume.nextChunkIndex = index + 1;
        saveVideoResume(resume);
        const percent = 5 + (uploaded / file.size) * 70;
        setVideoUploadProgress(percent, `Uploading video… ${Math.round((uploaded / file.size) * 100)}%`);
      } catch (error) {
        // Keep the checkpoint and temporary chunks after transport failures.
        // Selecting the same file again resumes here instead of starting over.
        if (!error?.networkError && !error?.uploadServiceUnavailable) {
          try {
            await mediaBridgeFetch('/api/writer/media-abort', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ uploadId, chunkCount })
            });
          } catch {}
          clearVideoResume();
        }
        throw error;
      }
    }

    setVideoUploadProgress(78, 'Sending video to GitHub Releases…');
    const finalizePayload = {
      uploadId,
      assetName,
      chunkCount,
      fileSize: file.size,
      fileType: file.type || 'application/octet-stream'
    };
    await finalizeVideoUpload(finalizePayload);

    const url = await waitForVideoRelease(uploadId, finalizePayload);
    clearVideoResume();
    return url;
  }

  async function insertInlineVideo(file, caption = '', {place=null} = {}) {
    if (!githubCredential) {
      showToast('Connect GitHub before uploading a video, then try again.', 6000);
      if (!connectDialog.open) connectDialog.showModal();
      return '';
    }

    try {
      videoFileInfo(file);
    } catch (error) {
      showToast(error.message, 6000);
      return '';
    }

    const token = place ? '' : `<!-- WRITER_VIDEO_UPLOAD_${Date.now()} -->`;
    if(token)insertBlock(token);
    videoUploadInFlight = true;
    setPublishingControls(Boolean(githubCredential));
    clearVideoUploadProgress();
    showToast('Uploading video…', 3000);

    try {
      const url = await uploadVideoAsset(file);
      updateVideoDiagnostic(activeVideoDiagnosticId, { stage: 'complete', detail: 'GitHub confirmed the published asset.', url, transferPercent: 100 });
      setVideoUploadProgress(100, 'Upload complete · placing video…');
      const markup=inlineVideoMarkup(url,caption);
      const placed=place?place(markup):replaceUploadToken(token,markup);
      if (placed) {
        updateVideoDiagnostic(activeVideoDiagnosticId, { stage: 'placed', detail: 'Video inserted into the editor. Save the article.' });
        showToast('Video uploaded to GitHub Releases and placed.');
      }
      if(place&&!placed){
        showToast('Video uploaded to GitHub but not placed. Use the upload manager to recover it.',8000);
        return '';
      }
      scheduleAutosave();
      return url;
    } catch (error) {
      if(token)replaceUploadToken(token, '');
      updateVideoDiagnostic(activeVideoDiagnosticId, {
        stage: 'error', error: error.message, detail: error.message,
        httpStatus: error.status || null,
        failureStage: videoDiagnosticRecords().find(item => item.id === activeVideoDiagnosticId)?.failureStage || error.endpoint || 'upload'
      });
      showToast(`Video upload failed: ${error.message}`, 9000);
      return '';
    } finally {
      videoUploadInFlight = false;
      setPublishingControls(Boolean(githubCredential));
      window.setTimeout(clearVideoUploadProgress, 1200);
      renderVideoDiagnostics();
      setSaveState('Unsaved changes');
    }
  }

  async function optimizeImage(file) {
    if (!file || !file.type.startsWith('image/')) throw new Error('Choose an image file.');
    if (file.type === 'image/gif') {
      if (file.size > 5 * 1024 * 1024) throw new Error('Keep GIF uploads under 5 MB.');
      return { blob: file, name: file.name };
    }

    const directTypes = new Set(['image/png','image/jpeg','image/webp','image/avif']);
    if (directTypes.has(file.type) && file.size <= 4 * 1024 * 1024) return { blob: file, name: file.name };

    const bitmap = await createImageBitmap(file);
    const maxDimension = 2400;
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.88));
    if (!blob) throw new Error('Could not optimize image.');
    return { blob, name: `${file.name.replace(/\.[^.]+$/, '')}.webp` };
  }

  function articleAssetScope() {
    const currentFilename = currentPath ? currentPath.split('/').pop() : fields.filename.value.trim();
    const filenameMatch = String(currentFilename || '').match(/^(\d{4})-(\d{2})-(\d{2})-(.+?)\.(?:md|markdown|html)$/i);

    if (filenameMatch) {
      return {
        year: filenameMatch[1],
        month: filenameMatch[2],
        slug: slugify(filenameMatch[4])
      };
    }

    const articleDate = String(fields.date.value || today());
    const dateMatch = articleDate.match(/^(\d{4})-(\d{2})-\d{2}$/);
    const now = new Date();
    return {
      year: dateMatch?.[1] || String(now.getFullYear()),
      month: dateMatch?.[2] || String(now.getMonth() + 1).padStart(2, '0'),
      slug: slugify(fields.title.value || 'article')
    };
  }

  function articleUploadPath(filename, scope = articleAssetScope()) {
    return 'assets/uploads/articles/' + scope.year + '/' + scope.month + '/' + scope.slug + '/' + filename;
  }
  async function uploadAsset(file, preferredName = '') {
    if (!githubCredential) throw new Error('Sign in with GitHub before uploading images.');
    // Capture the owning article before asynchronous image optimization.
    const scope = articleAssetScope();
    const optimized = await optimizeImage(file);
    let uploadName = preferredName || optimized.name;
    const optimizedExtension = optimized.name.match(/\.[^.]+$/)?.[0] || '';
    const preferredExtension = uploadName.match(/\.[^.]+$/)?.[0] || '';
    if (preferredName && optimizedExtension && preferredExtension.toLowerCase() !== optimizedExtension.toLowerCase()) {
      uploadName = `${preferredName.replace(/\.[^.]+$/, '')}${optimizedExtension}`;
    }
    const safeName = uploadName.replace(/[^A-Za-z0-9._-]+/g,'-');
    const path = articleUploadPath(safeName,scope);
    const bytes = new Uint8Array(await optimized.blob.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    let existingSha = '';
    try { const existing = await githubFetch(`/contents/${path}?ref=main`); existingSha = existing.sha || ''; } catch {}
    const payload = { message: `Upload article image ${safeName}`, content: btoa(binary), branch: 'main' };
    if (existingSha) payload.sha = existingSha;
    await githubFetch(`/contents/${path}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) }, true);
    return `/${path}`;
  }

  async function uploadFeaturedImage() {
    if (!selectedImageFile) { showToast('Choose an image first.'); return; }
    if (imageUploadInFlight) return;
    imageUploadInFlight = true;
    setPublishingControls(Boolean(githubCredential));
    uploadButton.disabled = true;
    uploadButton.textContent = 'Uploading…';
    try {
      // A replacement cover must have a new URL. Reusing the old filename can
      // leave Jekyll's existing responsive WebP variants and browser/CDN caches
      // serving the previous photo even after the original image is replaced.
      const originalName = selectedImageFile.name || 'cover.png';
      const stem = originalName.replace(/\.[^.]+$/, '').slice(0, 64) || 'cover';
      const extension = originalName.match(/\.[A-Za-z0-9]+$/)?.[0] || '.png';
      const nonce = (window.crypto?.randomUUID?.() || Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 8);
      const preferred = `${stem}-${Date.now().toString(36)}-${nonce}${extension}`;
      const path = await uploadAsset(selectedImageFile, preferred);
      fields.imagePath.value = path;
      // Keep the local blob alive for this editing session. GitHub's raw/CDN
      // endpoint can lag the successful commit briefly; swapping immediately
      // makes a good upload look broken.
      selectedImageFile = null;
      imageFileInput.value = '';
      showToast(currentPath ? 'Cover uploaded. Click Save changes to update the article.' : 'Cover uploaded. Save the article to use it.', 6000);
      scheduleAutosave();
      updatePreview();
    } catch (error) {
      showToast(`Image upload failed: ${error.message}`, 6000);
    } finally {
      imageUploadInFlight = false;
      uploadButton.textContent = 'Upload';
      setPublishingControls(Boolean(githubCredential));
    }
  }

  function clipboardImageFile(clipboardData) {
    if (!clipboardData) return null;
    const direct = [...(clipboardData.files || [])].find(file => file?.type?.startsWith('image/'));
    if (direct) return direct;
    for (const item of [...(clipboardData.items || [])]) {
      if (item.kind !== 'file' || !item.type?.startsWith('image/')) continue;
      const file = item.getAsFile?.();
      if (file) return file;
    }
    return null;
  }

  function namedClipboardImage(file) {
    const extensionByType = {
      'image/png': 'png',
      'image/jpeg': 'jpg',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'image/avif': 'avif'
    };
    const extension = extensionByType[file.type] || (file.name.match(/\.([A-Za-z0-9]+)$/)?.[1] || 'png').toLowerCase();
    const now = new Date();
    const stamp = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
      '-',
      String(now.getHours()).padStart(2, '0'),
      String(now.getMinutes()).padStart(2, '0'),
      String(now.getSeconds()).padStart(2, '0'),
      '-',
      String(now.getMilliseconds()).padStart(3, '0')
    ].join('');
    const articleStem = slugify(fields.title.value || 'article').slice(0, 42) || 'article';
    return new File([file], `${articleStem}-pasted-${stamp}.${extension}`, {
      type: file.type || `image/${extension}`,
      lastModified: Date.now()
    });
  }

  function replaceUploadToken(token, replacement) {
    const index = bodyEditor.value.indexOf(token);
    if (index < 0) return false;
    bodyEditor.setRangeText(replacement, index, index + token.length, 'preserve');
    bodyEditor.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }

  async function insertClipboardImage(file) {
    if (!githubCredential) {
      showToast('Connect GitHub before pasting images, then paste the image again.', 6000);
      if (!connectDialog.open) connectDialog.showModal();
      return;
    }

    const named = namedClipboardImage(file);
    const token = `<!-- WRITER_IMAGE_UPLOAD_${Date.now()} -->`;
    insertBlock(token);
    showToast('Uploading pasted image…', 3000);

    try {
      const path = await uploadAsset(named);
      const alt = named.name.replace(/-pasted-\d{8}-\d{6}-\d{3}\.[^.]+$/i, '').replace(/[-_]+/g, ' ').trim();
      if (replaceUploadToken(token, inlineImageMarkup(path, alt))) {
        showToast('Pasted image uploaded and placed.');
      }
    } catch (error) {
      replaceUploadToken(token, '');
      showToast(`Pasted image failed: ${error.message}`, 6000);
    }
  }

  async function insertInlineImage(file, alt = '', options = {}, {place=null} = {}) {
    if(place&&imageUploadInFlight){showToast('An image upload is already running.');return '';}
    if(place){imageUploadInFlight=true;setPublishingControls(Boolean(githubCredential));}
    try {
      const path=await uploadAsset(file);
      const markup=inlineImageMarkup(path,alt||file.name.replace(/\.[^.]+$/,''),options);
      if(place){
        if(!place(markup)){
          showToast('Image uploaded but not placed. Recover it from the media library or use '+path,9000);
          return '';
        }
      }else insertBlock(markup);
      showToast('Image uploaded and placed.');
      return path;
    } catch(error){
      showToast('Image insert failed: '+error.message,6000);
      if(!place)throw error;
      return '';
    } finally {
      if(place){imageUploadInFlight=false;setPublishingControls(Boolean(githubCredential));}
    }
  }

  const mediaLibraryView = app.querySelector('[data-media-library-view]');
  const mediaLibraryList = app.querySelector('[data-media-library-list]');
  const mediaLibrarySearch = app.querySelector('[data-media-library-search]');
  const mediaLibraryStats = app.querySelector('[data-media-library-stats]');
  let mediaLibraryEntries = [];
  let mediaLibraryFilter = 'all';
  let mediaLibraryLoaded = false;
  let mediaLibraryLoading = false;

  function normalizeMediaRef(value) {
    let ref = String(value || '').trim();
    if (!ref) return '';
    ref = ref.replace(/&amp;/g, '&').replace(/[),.;!?]+$/g, '');
    try {
      const url = new URL(ref, location.origin);
      if (url.origin === location.origin && url.pathname.startsWith('/assets/uploads/articles/')) {
        return decodeURIComponent(url.pathname);
      }
      if (/github\.com$/i.test(url.hostname) && url.pathname.includes('/releases/download/writer-media-')) {
        return url.origin + url.pathname;
      }
    } catch {}
    if (ref.startsWith('assets/uploads/articles/')) ref = '/' + ref;
    return ref;
  }

  function collectArticleMediaRefs({ imagePath = '', body = '' } = {}) {
    const refs = new Set();
    const add = value => {
      const normalized = normalizeMediaRef(value);
      if (normalized) refs.add(normalized);
    };

    add(imagePath);
    const source = String(body || '');
    for (const match of source.matchAll(/(?:https?:\/\/[^\s<>"'\])]+|\/?assets\/uploads\/articles\/[A-Za-z0-9_./%+-]+)/gi)) {
      const value = match[0];
      if (/assets\/uploads\/articles\//i.test(value) || /\/releases\/download\/writer-media-/i.test(value)) add(value);
    }
    return [...refs];
  }

  function mediaLibraryUsage(item) {
    const target = normalizeMediaRef(item?.url || item?.path || '');
    if (!target) return [];
    const usage = [];

    for (const remote of libraryEntries) {
      const entry = libraryDisplayEntry(remote);
      const refs = Array.isArray(entry.mediaRefs) ? entry.mediaRefs : [];
      if (!refs.some(ref => normalizeMediaRef(ref) === target)) continue;
      usage.push({
        path: entry.path,
        title: entry.title || entry.name,
        status: entry.status || 'draft'
      });
    }

    const localDraft = readLocalNewDraft();
    if (localDraft) {
      const refs = collectArticleMediaRefs({
        imagePath: localDraft.imagePath || '',
        body: localDraft.body || ''
      });
      if (refs.some(ref => normalizeMediaRef(ref) === target)) {
        usage.push({
          path: '',
          title: String(localDraft.title || '').trim() || 'Untitled local draft',
          status: 'local'
        });
      }
    }
    return usage;
  }

  function formatMediaBytes(bytes) {
    const size = Number(bytes) || 0;
    if (size < 1024) return size + ' B';
    if (size < 1024 * 1024) return (size / 1024).toFixed(size < 10 * 1024 ? 1 : 0) + ' KB';
    if (size < 1024 * 1024 * 1024) return (size / (1024 * 1024)).toFixed(size < 10 * 1024 * 1024 ? 1 : 0) + ' MB';
    return (size / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  }

  function mediaLibraryFilteredEntries() {
    const query = String(mediaLibrarySearch?.value || '').trim().toLowerCase();
    return mediaLibraryEntries.filter(item => {
      const usage = mediaLibraryUsage(item);
      if (mediaLibraryFilter === 'image' && item.kind !== 'image') return false;
      if (mediaLibraryFilter === 'video' && item.kind !== 'video') return false;
      if (mediaLibraryFilter === 'unused' && usage.length) return false;
      if (!query) return true;
      const haystack = [
        item.name,
        item.path,
        item.releaseTag,
        ...usage.map(link => link.title)
      ].filter(Boolean).join(' ').toLowerCase();
      return haystack.includes(query);
    });
  }

  function mediaPreviewMarkup(item) {
    const src = escapeHtml(item.url || '');
    if (item.kind === 'video') {
      return '<video src="' + src + '" controls muted playsinline preload="metadata" aria-label="' + escapeHtml(item.name || 'Video') + '"></video>';
    }
    return '<img src="' + src + '" alt="" loading="lazy">';
  }

  function renderMediaLibrary() {
    if (!mediaLibraryList || !mediaLibraryStats) return;

    const allUsage = mediaLibraryEntries.map(item => mediaLibraryUsage(item));
    const counts = {
      total: mediaLibraryEntries.length,
      images: mediaLibraryEntries.filter(item => item.kind === 'image').length,
      videos: mediaLibraryEntries.filter(item => item.kind === 'video').length,
      unused: allUsage.filter(usage => usage.length === 0).length
    };
    mediaLibraryStats.innerHTML =
      '<span><strong>' + counts.total + '</strong> total</span>' +
      '<span><strong>' + counts.images + '</strong> images</span>' +
      '<span><strong>' + counts.videos + '</strong> videos</span>' +
      '<span><strong>' + counts.unused + '</strong> unused</span>';

    const entries = mediaLibraryFilteredEntries();
    if (!entries.length) {
      mediaLibraryList.innerHTML = '<div class="writer-library-empty">No matching media.</div>';
      return;
    }

    mediaLibraryList.innerHTML = entries.map(item => {
      const usage = mediaLibraryUsage(item);
      const unused = usage.length === 0;
      const association = unused
        ? '<span class="writer-media-unused">Unused</span>'
        : '<span class="writer-media-used">Used in ' + usage.length + ' article' + (usage.length === 1 ? '' : 's') + '</span>';
      const articleLinks = usage.length
        ? '<div class="writer-media-associations">' + usage.map(link => link.path
            ? '<button type="button" data-media-open-article="' + escapeHtml(link.path) + '">' + escapeHtml(link.title) + '</button>'
            : '<span>' + escapeHtml(link.title) + '</span>'
          ).join('') + '</div>'
        : '<p class="writer-media-orphan-note">Nothing in Writer currently references this file. It is safe to review as an orphaned upload.</p>';
      const meta = [
        item.kind === 'video' ? 'Video' : 'Image',
        formatMediaBytes(item.size),
        item.createdAt ? formatDateTime(item.createdAt) : (item.storage === 'repository' ? 'Article upload' : '')
      ].filter(Boolean).join(' • ');

      return '<article class="writer-media-card' + (unused ? ' is-unused' : '') + '" data-media-key="' + escapeHtml(item.key || '') + '">' +
        '<div class="writer-media-preview">' + mediaPreviewMarkup(item) + '</div>' +
        '<div class="writer-media-card-body">' +
          '<div class="writer-media-card-status">' + association + '<span>' + escapeHtml(meta) + '</span></div>' +
          '<h3 title="' + escapeHtml(item.name || '') + '">' + escapeHtml(item.name || 'Untitled media') + '</h3>' +
          articleLinks +
          '<div class="writer-media-card-foot">' +
            '<span title="' + escapeHtml(item.url || item.path || '') + '">' + escapeHtml(item.storage === 'release' ? (item.releaseTag || 'GitHub Release') : (item.path || 'Repository')) + '</span>' +
            '<div class="writer-media-card-actions">' +
              '<a href="' + escapeHtml(item.url || '#') + '" target="_blank" rel="noopener noreferrer">Open</a>' +
              '<button type="button" data-media-delete>Delete</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</article>';
    }).join('');
  }

  function mediaKindFromName(name, contentType = '') {
    const lowerName = String(name || '').toLowerCase();
    const lowerType = String(contentType || '').toLowerCase();
    if (lowerType.startsWith('image/') || /\.(?:png|jpe?g|webp|gif|avif)$/i.test(lowerName)) return 'image';
    if (lowerType.startsWith('video/') || /\.(?:mp4|m4v|webm|mov)$/i.test(lowerName)) return 'video';
    return '';
  }

  async function publicRepoJson(path) {
    let response;
    try {
      response = await fetch('https://api.github.com/repos/' + repo + path, {
        mode: 'cors',
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28'
        }
      });
    } catch {
      throw new Error('Could not reach GitHub to scan uploaded media.');
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const remaining = response.headers.get('x-ratelimit-remaining');
      if (response.status === 403 && remaining === '0') {
        throw new Error('GitHub temporarily rate-limited the media scan. Try Refresh again in a few minutes.');
      }
      throw new Error(data?.message || ('GitHub returned ' + response.status + ' while scanning media.'));
    }
    return data;
  }

  async function scanArticleMedia() {
    const [tree, releases] = await Promise.all([
      publicRepoJson('/git/trees/main?recursive=1'),
      publicRepoJson('/releases?per_page=100')
    ]);

    if (tree?.truncated) throw new Error('GitHub returned an incomplete repository scan. Try Refresh again.');

    const repositoryAssets = (Array.isArray(tree?.tree) ? tree.tree : [])
      .filter(item => item?.type === 'blob' && String(item.path || '').startsWith('assets/uploads/articles/'))
      .map(item => {
        const kind = mediaKindFromName(item.path);
        if (!kind) return null;
        const path = String(item.path);
        return {
          id: path,
          key: 'repository:' + path,
          storage: 'repository',
          kind,
          name: path.split('/').pop() || path,
          path,
          url: '/' + path,
          size: Number(item.size) || 0,
          contentType: kind === 'image' ? 'image/*' : 'video/*',
          createdAt: null,
          updatedAt: null,
          sha: String(item.sha || '')
        };
      })
      .filter(Boolean);

    const releaseAssets = (Array.isArray(releases) ? releases : [])
      .filter(release => String(release?.tag_name || '').startsWith('writer-media-'))
      .flatMap(release => (Array.isArray(release?.assets) ? release.assets : []).map(asset => {
        const name = String(asset?.name || '');
        if (/^broadcast-(?:video|audio|image)-/i.test(name)) return null;
        const kind = mediaKindFromName(name, asset?.content_type);
        if (!kind) return null;
        return {
          id: Number(asset.id),
          key: 'release:' + Number(asset.id),
          storage: 'release',
          kind,
          name,
          url: String(asset.browser_download_url || ''),
          size: Number(asset.size) || 0,
          contentType: String(asset.content_type || ''),
          createdAt: asset.created_at || null,
          updatedAt: asset.updated_at || null,
          releaseId: Number(release.id) || null,
          releaseTag: String(release.tag_name || '')
        };
      }).filter(Boolean));

    return [...repositoryAssets, ...releaseAssets].sort((a, b) => {
      const aDate = String(a.createdAt || '');
      const bDate = String(b.createdAt || '');
      if (aDate || bDate) return bDate.localeCompare(aDate);
      return String(b.path || b.name || '').localeCompare(String(a.path || a.name || ''));
    });
  }

  function mediaDeleteRequestId() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID().replace(/-/g, '');
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 14);
  }

  async function queueMediaDeletion(item) {
    const requestId = mediaDeleteRequestId();
    const requestPath = 'assets/uploads/.writer-media-delete-requests/' + requestId + '.json';
    const request = {
      version: 1,
      requestId,
      requestedAt: new Date().toISOString(),
      storage: item.storage,
      kind: item.kind,
      name: item.name || '',
      assetId: item.storage === 'release' ? Number(item.id) : null,
      path: item.storage === 'repository' ? String(item.path || '') : ''
    };

    await githubFetch('/contents/' + requestPath, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Queue Writer media delete ' + requestId.slice(0, 8),
        content: encodeBase64(JSON.stringify(request, null, 2)),
        branch: 'main'
      })
    }, true);
  }

  async function loadMediaLibrary({ force = false } = {}) {
    if (!mediaLibraryView || mediaLibraryLoading) return;
    if (mediaLibraryLoaded && !force) {
      renderMediaLibrary();
      return;
    }
    if (!githubCredential) {
      mediaLibraryList.innerHTML = '<div class="writer-library-empty">Connect GitHub to load your uploaded media.</div>';
      return;
    }

    mediaLibraryLoading = true;
    mediaLibraryList.innerHTML = '<div class="writer-library-empty">Scanning images, videos and article references…</div>';
    try {
      if (!libraryEntries.length) await loadLibrary({ hydrate: true });
      else await hydrateLibrary();
      mediaLibraryEntries = await scanArticleMedia();
      mediaLibraryLoaded = true;
      renderMediaLibrary();
    } catch (error) {
      mediaLibraryList.innerHTML = '<div class="writer-library-empty">Could not load media: ' + escapeHtml(error.message) + '</div>';
    } finally {
      mediaLibraryLoading = false;
    }
  }

  async function deleteMediaLibraryItem(item) {
    if (!item || !githubCredential) return;
    const usage = mediaLibraryUsage(item);
    const names = usage.map(link => link.title).filter(Boolean);
    const warning = usage.length
      ? '\n\nWARNING: this file is still referenced by ' + names.join(', ') + '. Deleting it will leave broken media in ' + (usage.length === 1 ? 'that article' : 'those articles') + '.'
      : '\n\nWriter does not currently find this file in any article.';
    if (!window.confirm('Delete “' + (item.name || 'this media file') + '” permanently?' + warning + '\n\nThe deletion will be processed by GitHub in the background.')) return;

    try {
      await queueMediaDeletion(item);
      mediaLibraryEntries = mediaLibraryEntries.filter(entry => entry.key !== item.key);
      renderMediaLibrary();
      showToast('Media deletion queued. GitHub will remove the stored file shortly.', 6000);
    } catch (error) {
      showToast('Could not queue media deletion: ' + error.message, 7000);
    }
  }

  function showMediaLibrary({ updateRoute = true, replaceRoute = false } = {}) {
    if (writerSaveNavigationBlocked() || !preserveDraftBeforeNavigation()) return false;
    writerNavigationEpoch++;
    dirty = false;
    setWriterScreen('media');
    setSaveState('Media');
    setDocumentStatus('Media library');
    setLocalStatus('Uploads and article usage', 'ready');
    if (updateRoute) setWriterRoute('media', { replace: replaceRoute });
    void loadMediaLibrary();
    return true;
  }
  async function loadHistory() {
    if (!currentPath) { showToast('Save the article before viewing history.'); return; }
    historyList.innerHTML = '<p>Loading history…</p>';
    historyDialog.showModal();
    try {
      const commits = await githubFetch(`/commits?path=${encodeURIComponent(currentPath)}&per_page=12`);
      historyList.innerHTML = commits.length ? commits.map(commit => {
        const message = commit.commit?.message?.split('\n')[0] || 'Update';
        const date = commit.commit?.committer?.date || commit.commit?.author?.date || '';
        return `<a class="writer-history-item" href="${escapeHtml(commit.html_url)}" target="_blank" rel="noopener noreferrer"><strong>${escapeHtml(message)}</strong><span>${escapeHtml(formatDateTime(date))} • ${escapeHtml(commit.sha.slice(0,7))}</span></a>`;
      }).join('') : '<p>No revision history found.</p>';
    } catch (error) {
      historyList.innerHTML = `<p>Could not load history: ${escapeHtml(error.message)}</p>`;
    }
  }

  function removeSlashCommand() {
    const cursor = bodyEditor.selectionStart;
    const before = bodyEditor.value.slice(0, cursor);
    const lineStart = before.lastIndexOf('\n') + 1;
    const line = before.slice(lineStart).trim();
    if (!/^\/(stats|tale|pick|video|youtube|image|html|source|divider)$/.test(line)) return '';
    bodyEditor.setRangeText('', lineStart, cursor, 'end');
    return line.slice(1);
  }

  function copyMarkdown() {
    navigator.clipboard.writeText(fullMarkdown(currentPublished)).then(() => showToast('Full Markdown copied.')).catch(() => showToast('Clipboard access was blocked.'));
  }

  function downloadMarkdown() {
    const blob = new Blob([fullMarkdown(currentPublished)], { type:'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fields.filename.value.trim() || `${fields.date.value || today()}-${slugify(fields.title.value || 'article')}.md`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Show changes on the next screen frame while the user is typing.
  // Group only events arriving in the same frame, not a typing pause.
  function schedulePreview() {
    if (previewTimer) return;
    previewTimer = window.requestAnimationFrame(() => {
      previewTimer = 0;
      updatePreview();
    });
  }

  // Visual-first Writer; never a second stored article format.
  const crepeToggle = app.querySelector('[data-writer-crepe-toggle]');
  const crepeRoot = app.querySelector('[data-writer-crepe-root]');
  const crepeThemeToggle = app.querySelector('[data-writer-crepe-theme-toggle]');
  function setCrepeTheme(theme, {persist=false} = {}) {
    const next=theme==='light'?'light':'dark';
    if(crepeRoot) crepeRoot.dataset.crepeTheme=next;
    if(crepeThemeToggle) {
      const dark=next==='dark';
      crepeThemeToggle.textContent=dark?'Editor: Dark':'Editor: Light';
      crepeThemeToggle.setAttribute('aria-pressed',String(dark));
      crepeThemeToggle.setAttribute('aria-label',dark?'Use light editor':'Use dark editor');
      crepeThemeToggle.title=dark?'Switch visual editor to light mode':'Switch visual editor to dark mode';
    }
    if(persist) {try {localStorage.setItem('matlock-writer:crepe-theme',next);} catch {}}
  }
  let savedCrepeTheme;
  try {savedCrepeTheme=localStorage.getItem('matlock-writer:crepe-theme');} catch {}
  setCrepeTheme(savedCrepeTheme);
  crepeThemeToggle?.addEventListener('click',()=>setCrepeTheme(crepeRoot.dataset.crepeTheme==='dark'?'light':'dark',{persist:true}));
  let crepeSession = null, crepeLoading = false, crepeGeneration = 0, crepeDialogWrite = false;
  let pendingCrepeInsertion = null;
  let pendingCrepeHtmlEdit = null;
  let pendingCrepeMediaEdit = null;
  const CREPE_MODE_KEY='matlock-writer:editor-mode';
  let preferredEditorMode='visual';
  try {if(localStorage.getItem(CREPE_MODE_KEY)==='markdown')preferredEditorMode='markdown';} catch {}
  let pendingDefaultCrepe=false;
  function chooseEditorMode(mode) {
    preferredEditorMode=mode==='markdown'?'markdown':'visual';
    try {localStorage.setItem(CREPE_MODE_KEY,preferredEditorMode);} catch {}
  }
  function maybeEnterDefaultCrepe() {
    if (!pendingDefaultCrepe || crepeLoading || crepeSession ||
        preferredEditorMode!=='visual' || editorView.hidden ||
        !app.dataset.writerLayoutReady || workspace.dataset.viewMode==='preview' ||
        app.querySelector('dialog[open]')) return;
    pendingDefaultCrepe=false;
    void enterCrepe({automatic:true});
  }
  function requestDefaultCrepe() {
    if (preferredEditorMode!=='visual' || crepeSession) return;
    pendingDefaultCrepe=true;
    window.requestAnimationFrame(maybeEnterDefaultCrepe);
  }
  function keepCurrentMarkdown() {
    pendingDefaultCrepe=false;
    if (!crepeSession && crepeLoading) ++crepeGeneration;
  }
  window.addEventListener('matlock-writer:layout-ready',maybeEnterDefaultCrepe);
  // Do not switch surfaces underneath an author using a slow-loading draft.
  bodyEditor.addEventListener('pointerdown',keepCurrentMarkdown);
  bodyEditor.addEventListener('input',keepCurrentMarkdown);
  app.addEventListener('close',()=>window.requestAnimationFrame(maybeEnterDefaultCrepe),true);
  const crepeStructuredTools = new Set(['tale','stats','prediction','html']);
  const crepeMediaTools = new Set(['image','video','youtube','x']);
  function prepareCrepeInsertion(type,coords) {
    pendingCrepeInsertion = null;
    if (!crepeSession) return true;
    const session=crepeSession;
    guardCrepeHost();
    if (crepeSession!==session) return false;
    try {
      const anchor=session.api.prepareGraphicInsertion(coords);
      // Existing matchup autofill still reads the canonical source caret.
      // Map the visual block's source offset rather than guessing a fighter.
      bodyEditor.setSelectionRange(anchor.contextOffset,anchor.contextOffset);
      pendingCrepeInsertion={session,anchor,type:type==='prediction'?'pick':type};
      return true;
    } catch(error) {
      showToast(error.message+' Switch to Markdown if needed.',6500);
      return false;
    }
  }
  function commitCrepeInsertion(type,label,code) {
    const pending=pendingCrepeInsertion,session=crepeSession;
    if (!pending || !session || pending.session!==session || pending.type!==type ||
        !equalCrepeState(canonicalCrepeState(),session.state)) {
      showToast('The article changed. Close this dialog and reopen the graphic tool.',6500);
      return false;
    }
    let id;
    do { id=htmlBlockId(); } while (htmlBlocks.has(id));
    const block={id,label,code};
    // Register the payload with the existing Writer map before the visual
    // transaction projects its new reference into the canonical body.
    htmlBlocks.set(id,block);
    try {
      const next=session.api.insertGraphic(pending.anchor,id,htmlBlockToken(block),code);
      if (!equalCrepeState(canonicalCrepeState(),next)) throw new Error('Canonical graphic insertion mismatch.');
      pendingCrepeInsertion=null;
      return true;
    } catch(error) {
      const retained=htmlVisualTokenRefs(bodyEditor.value).some(ref=>ref.id===id);
      if (retained) {
        pendingCrepeInsertion=null;
        leaveCrepe('Graphic retained in Markdown. Visual mode closed to protect the article.');
        return true;
      }
      htmlBlocks.delete(id);
      showToast('Graphic not inserted. '+error.message,6500);
      console.error('Visual graphic insertion',error);
      return false;
    }
  }
  function prepareCrepeHtmlDialog(id){
    pendingCrepeHtmlEdit=null;
    const session=crepeSession;
    guardCrepeHost();
    if(!session||crepeSession!==session)return false;
    if(!id){
      if(pendingCrepeInsertion?.session===session&&pendingCrepeInsertion.type==='html')return true;
      return prepareCrepeInsertion('html');
    }
    pendingCrepeInsertion=null;
    try{
      pendingCrepeHtmlEdit={session,id,plan:session.api.prepareHtmlEdit(id)};
      return true;
    }catch(error){showToast(error.message,6500);return false;}
  }
  function commitCrepeHtmlEdit(id,label,code){
    const pending=pendingCrepeHtmlEdit,session=crepeSession;
    if(!pending||!session||pending.session!==session||pending.id!==id||
       !equalCrepeState(canonicalCrepeState(),session.state)){
      showToast('The article changed. Reopen the HTML visual.',6500);return false;
    }
    try{
      const token=code===null?null:htmlBlockToken({id,label});
      const next=session.api.editHtmlGraphic(pending.plan,token,code);
      if(!equalCrepeState(canonicalCrepeState(),next))throw new Error('HTML visual did not synchronize.');
      pendingCrepeHtmlEdit=null;
      return true;
    }catch(error){console.error('Visual HTML edit:',error);showToast(error.message,6500);return false;}
  }
  function commitCrepeMedia(type,markup,pending=pendingCrepeInsertion) {
    const session=crepeSession;
    if(!pending||pending!==pendingCrepeInsertion||pending.session!==session||pending.type!==type||
       !session||!equalCrepeState(canonicalCrepeState(),session.state)){
      showToast('The article changed. Reopen the media tool to choose a new placement.',6500);return false;
    }
    const before=bodyEditor.value;
    try{
      const next=session.api.insertMedia(pending.anchor,markup,type);
      if(!equalCrepeState(canonicalCrepeState(),next))throw new Error('Canonical media insertion mismatch.');
      pendingCrepeInsertion=null;
      updatePreview();scheduleAutosave();return true;
    }catch(error){
      if(bodyEditor.value!==before&&bodyEditor.value.includes(markup)){
        pendingCrepeInsertion=null;
        leaveCrepe('Media retained in Markdown. Visual mode closed to protect the article.');
        return true;
      }
      showToast('Media not inserted. '+error.message,6500);
      console.error('Visual media insertion',error);return false;
    }
  }
  function placeWriterMedia(type,markup){
    if(crepeSession||pendingCrepeInsertion?.type===type)return commitCrepeMedia(type,markup);
    insertBlock(markup);return true;
  }
  // Capture the specific visual article and insertion point before a network
  // upload. A delayed upload may not target a different article or dialog.
  function visualMediaPlacement(type,dialog){
    if(!crepeSession&&pendingCrepeInsertion?.type!==type)return null;
    const pending=pendingCrepeInsertion;
    return markup=>dialog.open&&commitCrepeMedia(type,markup,pending);
  }
  // A file transfer is a single durable upload, anchored at the actual
  // visual selection (paste) or drop position. Never use a hidden textarea
  // caret, temporary blob URL, or a source placeholder in visual mode.
  function visualTransferFiles(transfer){
    if(!transfer)return [];
    const files=[...(transfer.files||[])];
    if(files.length)return files;
    return [...(transfer.items||[])].filter(item=>item.kind==='file')
      .map(item=>item.getAsFile?.()).filter(Boolean);
  }
  async function insertVisualTransfer(files,kind,coords){
    if(files.length!==1){showToast('Paste or drop one image or video at a time.');return;}
    const file=files[0],type=file.type.startsWith('image/')?'image':file.type.startsWith('video/')?'video':'';
    if(!type){showToast('Choose an image or video file.');return;}
    if(imageUploadInFlight||videoUploadInFlight){showToast('A media upload is already running.');return;}
    if(!githubCredential){
      showToast('Connect GitHub before uploading images or videos, then try again.',6000);
      if(!connectDialog.open)connectDialog.showModal();
      return;
    }
    if(!prepareCrepeInsertion(type,coords))return;
    const pending=pendingCrepeInsertion;
    const place=markup=>commitCrepeMedia(type,markup,pending);
    try{
      if(type==='video')await insertInlineVideo(file,'',{place});
      else{
        const image=kind==='paste'?namedClipboardImage(file):file;
        const alt=kind==='paste'?(fields.title.value.trim()||'Image'):'';
        await insertInlineImage(image,alt,{}, {place});
      }
    }finally{
      if(pendingCrepeInsertion===pending)pendingCrepeInsertion=null;
    }
  }
  const crepeMediaEditDialog=app.querySelector('[data-crepe-media-edit-dialog]');
  function updateCrepeMediaEditControls(){
    if(!crepeMediaEditDialog)return;
    const flow=crepeMediaEditDialog.querySelector('[data-crepe-media-flow]').value;
    const align=crepeMediaEditDialog.querySelector('[data-crepe-media-align]');
    const width=crepeMediaEditDialog.querySelector('[data-crepe-media-width]');
    align.querySelector('option[value="center"]').disabled=flow==='wrap';
    if(flow==='wrap'&&align.value==='center')align.value='left';
    width.max=String(mediaWidthValue(100,flow));
    width.value=String(mediaWidthValue(width.value,flow));
  }
  function openCrepeMediaEdit(plan){
    guardCrepeHost();
    if(!crepeSession||!plan||!crepeMediaEditDialog)return;
    try{
      const old=existingMediaProperties(plan.value,plan.kind);
      pendingCrepeMediaEdit={session:crepeSession,plan};
      const d=crepeMediaEditDialog;
      d.querySelector('[data-crepe-media-title]').textContent='Edit '+plan.kind;
      d.querySelector('[data-crepe-media-url]').value=old.url;
      d.querySelector('[data-crepe-media-accessible-label]').textContent=plan.kind==='image'?'Alt text':'Accessible label';
      d.querySelector('[data-crepe-media-accessible]').value=old.title;
      d.querySelector('[data-crepe-media-caption]').value=old.caption;
      d.querySelector('[data-crepe-media-flow]').value=old.layout.flow;
      d.querySelector('[data-crepe-media-align]').value=old.layout.align;
      d.querySelector('[data-crepe-media-width]').value=String(old.layout.width);
      updateCrepeMediaEditControls();
      d.showModal();
    }catch(error){pendingCrepeMediaEdit=null;showToast(error.message,6500);}
  }
  function saveCrepeMediaEdit(){
    const pending=pendingCrepeMediaEdit,session=crepeSession,d=crepeMediaEditDialog;
    if(!pending||!session||pending.session!==session||!d?.open||
       !equalCrepeState(canonicalCrepeState(),session.state)){
      showToast('The article changed. Reopen the media properties.',6500);return;
    }
    try{
      const raw=editExistingMediaMarkup(pending.plan.value,pending.plan.kind,{
        url:d.querySelector('[data-crepe-media-url]').value,
        title:d.querySelector('[data-crepe-media-accessible]').value,
        caption:d.querySelector('[data-crepe-media-caption]').value,
        flow:d.querySelector('[data-crepe-media-flow]').value,
        align:d.querySelector('[data-crepe-media-align]').value,
        width:d.querySelector('[data-crepe-media-width]').value
      });
      if(raw!==pending.plan.value){
        const next=session.api.updateMedia(pending.plan,raw);
        if(!equalCrepeState(canonicalCrepeState(),next))throw new Error('Media source did not synchronize.');
        updatePreview();scheduleAutosave();
      }
      pendingCrepeMediaEdit=null;d.close();
    }catch(error){console.error('Media properties:',error);showToast(error.message,6500);}
  }
  if(crepeMediaEditDialog){
    crepeMediaEditDialog.querySelector('[data-crepe-media-flow]').addEventListener('change',updateCrepeMediaEditControls);
    crepeMediaEditDialog.querySelector('[data-crepe-media-save]').addEventListener('click',saveCrepeMediaEdit);
    crepeMediaEditDialog.addEventListener('close',()=>{if(!crepeMediaEditDialog.open)pendingCrepeMediaEdit=null;});
  }
  function canonicalCrepeState() {
    return {body: bodyEditor.value, blocks: htmlVisualTokenRefs(bodyEditor.value).map(ref => ({
      id:ref.id, token:ref.token, code:htmlBlocks.get(ref.id)?.code || ''
    }))};
  }
  const equalCrepeState = (a,b) => a.body === b.body && JSON.stringify(a.blocks) === JSON.stringify(b.blocks);
  function leaveCrepe(message = '') {
    pendingDefaultCrepe=false;
    pendingCrepeMediaEdit=null;
    if(crepeMediaEditDialog?.open)crepeMediaEditDialog.close();
    if(pendingCrepeHtmlEdit||pendingCrepeInsertion?.type==='html'){
      pendingCrepeHtmlEdit=null;pendingCrepeInsertion=null;editingHtmlBlockId='';
      const dialog=app.querySelector('[data-html-dialog]');
      if(dialog?.open)dialog.close();
    }
    ++crepeGeneration;
    const session = crepeSession;
    crepeSession = null;
    delete app.dataset.crepeActive;
    bodyEditor.hidden = false;
    if (crepeRoot) crepeRoot.hidden = true;
    if (crepeThemeToggle) crepeThemeToggle.hidden = true;
    app.dataset.writerEditorMode='markdown';
    if (crepeToggle) { crepeToggle.textContent='Visual editor'; crepeToggle.setAttribute('aria-pressed','false'); crepeToggle.title='Switch to visual editing'; }
    if (session) {
      crepeLoading = true; crepeToggle.disabled = true;
      void session.api.unmount().catch(console.error).finally(()=>{
        crepeRoot.replaceChildren(); crepeLoading=false; crepeToggle.disabled=false;
        maybeEnterDefaultCrepe();
      });
    }
    if (message) showToast(message,6500);
  }
  function guardCrepeHost() {
    if (crepeSession && !crepeDialogWrite && !equalCrepeState(canonicalCrepeState(),crepeSession.state)) {
      leaveCrepe('Markdown changed outside visual mode. Your changes were retained.');
    }
  }
  function applyCrepeChange(generation,next) {
    const session=crepeSession;
    if (!session || generation!==crepeGeneration) return;
    const before=canonicalCrepeState();
    if (crepeDialogWrite) {
      if (!equalCrepeState(before,next)) throw new Error('Graphic dialog projection changed unrelated source');
      session.state=next; return;
    }
    if (!equalCrepeState(before,session.state)) throw new Error('Writer source changed externally');
    for (const block of next.blocks) if (!htmlBlocks.has(block.id)) throw new Error('Unknown graphic');
    const changed=JSON.stringify(before.blocks)!==JSON.stringify(next.blocks);
    if (before.body===next.body && !changed) return;
    for (const block of next.blocks) {
      const old=htmlBlocks.get(block.id);
      htmlBlocks.set(block.id,{...old, label:cleanHtmlLabel(block.token.match(/^\[HTML VISUAL · (.*?) · #/)?.[1] || old.label),code:block.code});
    }
    bodyEditor.value=next.body; session.state=next;
    if (changed) renderHtmlBlockRail();
    schedulePreview(); updateDocumentStatus(); scheduleAutosave();
  }
  function syncCrepeGraphic(id) {
    if (!crepeSession) return;
    try {
      crepeDialogWrite=true;
      const block=htmlBlocks.get(id);
      crepeSession.api.updateGraphic(id,htmlBlockToken(block),block.code);
      const next=crepeSession.api.readState();
      if (!equalCrepeState(canonicalCrepeState(),next)) throw new Error('Graphic edit source mismatch');
      crepeSession.state=next;
    } catch(error) {
      console.error(error);
      leaveCrepe('Graphic saved in Markdown. Visual mode was closed to preserve your source.');
    } finally { crepeDialogWrite=false; }
  }
  let crepeThemePromise;
  function loadCrepeTheme() {
    if (crepeThemePromise) return crepeThemePromise;
    const css=document.createElement('link');
    css.rel='stylesheet'; css.href='/assets/writer-crepe/editor.css'; css.dataset.writerCrepeTheme='';
    crepeThemePromise=new Promise((resolve,reject)=>{
      css.addEventListener('load',resolve,{once:true});
      css.addEventListener('error',()=>{css.remove();crepeThemePromise=null;reject(new Error('Visual editor stylesheet unavailable'));},{once:true});
    });
    document.head.append(css);
    return crepeThemePromise;
  }
  async function enterCrepe({automatic=false} = {}) {
    if (crepeSession || crepeLoading || !crepeRoot || editorView.hidden) return;
    const initial=canonicalCrepeState();
    if (initial.blocks.some(b=>!b.code || !/^\s*<section\b[\s\S]*<\/section>\s*$/i.test(b.code)) ||
        new Set(initial.blocks.map(b=>b.id)).size!==initial.blocks.length) {
      app.dataset.writerEditorMode='markdown';
      showToast('This article contains unsupported or unresolved graphics. Opened in Markdown to preserve its contents.',6500); return;
    }
    const generation=++crepeGeneration;
    crepeLoading=true; crepeToggle.disabled=true;
    app.dataset.writerEditorMode='loading';
    crepeToggle.textContent='Loading…';
    let api;
    try {
      const [module] = await Promise.all([import('/assets/writer-crepe/editor.js'), loadCrepeTheme()]);
      if (generation!==crepeGeneration || editorView.hidden || !equalCrepeState(initial,canonicalCrepeState()) ||
          (automatic && (workspace.dataset.viewMode==='preview' || app.querySelector('dialog[open]')))) return;
      crepeRoot.hidden=false; crepeRoot.style.visibility='hidden';
      api=await module.open(crepeRoot,initial.body,initial.blocks.map(b=>[b.id,b.code]),{
        readMediaLayout: readPreviewMediaLayout,
        isStructuredGraphic: code=>Boolean(structuredMeta(code)),
        onChange: next=>applyCrepeChange(generation,next),
        onError:(error,fatal)=>{
          console.error(error);
          if (fatal) queueMicrotask(()=>{if(generation===crepeGeneration) leaveCrepe('Visual edit could not synchronize. Last valid Markdown retained.');});
          else showToast(error.message,5000);
        }
      });
      if (generation!==crepeGeneration || editorView.hidden || !equalCrepeState(initial,canonicalCrepeState()) || !equalCrepeState(initial,api.readState()) ||
          (automatic && (workspace.dataset.viewMode==='preview' || app.querySelector('dialog[open]')))) {
        await api.unmount(); return;
      }
      crepeSession={api,state:initial}; bodyEditor.hidden=true; app.dataset.crepeActive='true';
      app.dataset.writerEditorMode='visual';
      crepeRoot.style.visibility=''; crepeToggle.textContent='Markdown editor'; crepeToggle.title='Switch to Markdown editing'; crepeToggle.setAttribute('aria-pressed','true');
      if (crepeThemeToggle) crepeThemeToggle.hidden=false;
      if (workspace.dataset.viewMode==='preview') app.querySelector('[data-view="write"]')?.click();
    } catch(error) {
      console.error(error);
      if(api) await api.unmount().catch(()=>{});
      showToast('Visual editor unavailable. Markdown is unchanged.',6000);
    } finally {
      if (!crepeSession) {crepeRoot.hidden=true; crepeRoot.style.visibility=''; crepeRoot.replaceChildren(); bodyEditor.hidden=false; app.dataset.writerEditorMode='markdown'; crepeToggle.textContent='Visual editor';}
      crepeLoading=false; crepeToggle.disabled=false;
      maybeEnterDefaultCrepe();
    }
  }
  // Every article offers both modes; explicit mode choices are remembered.
  if (crepeToggle && crepeRoot) {
    crepeToggle.hidden=false;
    crepeToggle.addEventListener('click',()=>{
      pendingDefaultCrepe=false;
      if(crepeSession) {chooseEditorMode('markdown'); leaveCrepe();}
      else {chooseEditorMode('visual'); void enterCrepe();}
    });
    crepeRoot.addEventListener('writer-crepe:edit',event=>{
      guardCrepeHost();
      const id=event.detail?.token?.match(/#([A-Za-z0-9_-]+)\]$/)?.[1];
      if(crepeSession&&id){
        if(!openStructuredBlockById(id))openHtmlDialog(id);
      }
    });
    crepeRoot.addEventListener('writer-crepe:media-edit',event=>openCrepeMediaEdit(event.detail?.plan));
    // Route file transfers before Milkdown or the outer dropzone consumes
    // them. Ordinary text paste and internal block dragging stay native.
    for (const type of ['paste','drop']) {
      crepeRoot.addEventListener(type,event=>{
        const transfer=event.clipboardData || event.dataTransfer;
        if (!crepeSession || !transfer || (!transfer.files?.length && ![...(transfer.items || [])].some(item=>item.kind==='file'))) return;
        event.preventDefault(); event.stopImmediatePropagation();
        if(type==='drop')dropHint.hidden=true;
        const files=visualTransferFiles(transfer);
        const coords=type==='drop'?{left:event.clientX,top:event.clientY}:undefined;
        void insertVisualTransfer(files,type,coords).catch(error=>showToast(error.message,6500));
      },true);
    }
    // Only the existing structured tools are integrated at this stage.
    // Other cursor-based tools must not use the hidden source caret.
    app.addEventListener('click',event=>{
      const control=event.target.closest('[data-insert],[data-tool],[data-html-block-edit],[data-html-block-delete],[data-wordtool],[data-wordtools-outline-offset]');
      const layoutTool=control && ['focus','fullscreen'].includes(control.dataset.wordtool);
      if(!crepeSession && control && !layoutTool) keepCurrentMarkdown();
      if(crepeSession && control && !layoutTool && !crepeStructuredTools.has(control.dataset.tool) && !crepeMediaTools.has(control.dataset.tool)) {
        event.stopImmediatePropagation(); event.preventDefault();
        showToast('Switch to Markdown editor to use this insertion tool.');
      }
    },true);
    for (const selector of ['[data-tale-dialog]','[data-stats-dialog]','[data-pick-dialog]','[data-image-dialog]','[data-video-dialog]','[data-youtube-dialog]','[data-x-dialog]','[data-html-dialog]']) {
      const dialog=app.querySelector(selector);
      dialog?.addEventListener('close',()=>{
        if(!dialog.open){
          pendingCrepeInsertion=null;
          if(selector==='[data-html-dialog]')pendingCrepeHtmlEdit=null;
        }
      });
    }
  }

initializeWriterAutoCorrect();

Object.values(fields).forEach(el => {
  el.addEventListener('input', () => {
    if (el === fields.filename && !currentPath) filenameTouched = true;
    schedulePreview();
    updateDocumentStatus();
    scheduleAutosave();
  });
  el.addEventListener('change', () => {
    schedulePreview();
    updateDocumentStatus();
    scheduleAutosave();
  });
});

  app.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
    workspace.dataset.viewMode = button.dataset.view;
    app.querySelectorAll('[data-view]').forEach(btn => btn.setAttribute('aria-pressed', String(btn === button)));
    app.dataset.writerView=button.dataset.view;
    if(button.dataset.view!=='preview') window.requestAnimationFrame(maybeEnterDefaultCrepe);
  }));
  app.querySelectorAll('[data-preview-size]').forEach(button => button.addEventListener('click', () => {
    previewFrame.dataset.previewSize = button.dataset.previewSize;
    app.querySelectorAll('[data-preview-size]').forEach(btn => btn.setAttribute('aria-pressed', String(btn === button)));
  }));

  setPreviewTheme(readPreviewTheme());
  previewThemeToggle?.addEventListener('click', () => {
    setPreviewTheme(previewFrame.dataset.previewTheme === 'dark' ? 'light' : 'dark', { persist: true });
  });

  app.querySelectorAll('[data-library-filter]').forEach(button => button.addEventListener('click', () => {
    libraryFilter = button.dataset.libraryFilter;
    app.querySelectorAll('[data-library-filter]').forEach(btn => btn.setAttribute('aria-pressed', String(btn === button)));
    renderLibrary();
    hydrateEditedTimes();
  }));

  app.querySelectorAll('[data-insert]').forEach(button => button.addEventListener('click', () => handleSimpleInsert(button.dataset.insert)));
  app.querySelectorAll('[data-tool]').forEach(button => button.addEventListener('click', () => openTool(button.dataset.tool)));
  app.querySelector('[data-show-library]').addEventListener('click', showLibrary);
  app.querySelector('[data-show-media-library]')?.addEventListener('click', showMediaLibrary);
  app.querySelector('[data-new-article]').addEventListener('click', () => resetNewArticle());
  app.querySelector('[data-library-new]').addEventListener('click', () => resetNewArticle());
  app.querySelector('[data-library-media]')?.addEventListener('click', showMediaLibrary);
  app.querySelector('[data-media-articles]')?.addEventListener('click', showLibrary);
  app.querySelector('[data-media-refresh]')?.addEventListener('click', () => loadMediaLibrary({ force: true }));
  app.querySelector('[data-github-connect]').addEventListener('click', () => connectDialog.showModal());
  app.querySelector('[data-github-authorize]').addEventListener('click', connectGitHub);
  saveDraftButton.addEventListener('click', () => saveArticle('save'));
  publishButton.addEventListener('click', requestPublishWithChecks);
  scheduleButton.addEventListener('click', () => saveArticle('schedule'));
  publishCheckProceed.addEventListener('click', () => { publishCheckDialog.close(); saveArticle('publish'); });
  uploadButton.addEventListener('click', uploadFeaturedImage);
  app.querySelector('[data-history]').addEventListener('click', loadHistory);
  app.querySelector('[data-copy-markdown]').addEventListener('click', copyMarkdown);
  app.querySelector('[data-download-markdown]').addEventListener('click', downloadMarkdown);
  librarySearch.addEventListener('input', () => {
    renderLibrary();
    window.clearTimeout(librarySearchTimer);
    librarySearchTimer = window.setTimeout(hydrateEditedTimes, 300);
  });

  app.querySelectorAll('[data-media-filter]').forEach(button => button.addEventListener('click', () => {
    mediaLibraryFilter = button.dataset.mediaFilter || 'all';
    app.querySelectorAll('[data-media-filter]').forEach(btn => btn.setAttribute('aria-pressed', String(btn === button)));
    renderMediaLibrary();
  }));
  mediaLibrarySearch?.addEventListener('input', renderMediaLibrary);
  mediaLibraryList?.addEventListener('click', event => {
    const articleButton = event.target.closest('[data-media-open-article]');
    if (articleButton) {
      loadArticle(articleButton.dataset.mediaOpenArticle);
      return;
    }
    const deleteButton = event.target.closest('[data-media-delete]');
    if (!deleteButton) return;
    const card = deleteButton.closest('[data-media-key]');
    const item = mediaLibraryEntries.find(entry => entry.key === card?.dataset.mediaKey);
    if (item) void deleteMediaLibraryItem(item);
  });

  libraryList.addEventListener('click', event => {
    if (event.target.closest('[data-library-resume-local]')) {
      resumeLocalNewDraft();
      return;
    }
    if (event.target.closest('[data-library-discard-local]')) {
      if (!window.confirm('Discard this browser-only draft? This cannot be undone from Writer.')) return;
      try { localStorage.removeItem('matlock-writer:new'); } catch {}
      renderLibrary();
      showToast('Local draft discarded.');
      return;
    }

    const card = event.target.closest('[data-library-path]');
    if (!card) return;
    const path = card.dataset.libraryPath;
    if (event.target.closest('[data-library-unpublish]')) { void unpublishLibraryArticle(path); return; }
    if (event.target.closest('[data-library-delete]')) { void deleteLibraryArticle(path); return; }
    if (event.target.closest('[data-library-edit]')) loadArticle(path);
    if (event.target.closest('[data-library-duplicate]')) duplicateArticle(path);
  });

  imageFileInput.addEventListener('change', () => {
    selectedImageFile = imageFileInput.files?.[0] || null;
    if (localImageUrl) URL.revokeObjectURL(localImageUrl);
    localImageUrl = selectedImageFile ? URL.createObjectURL(selectedImageFile) : '';
    uploadButton.disabled = !selectedImageFile || !githubCredential;
    updatePreview();

    if (!selectedImageFile) return;
    if (githubCredential) {
      uploadFeaturedImage();
    } else {
      showToast('Cover selected locally. Connect GitHub to upload it before saving.', 6000);
    }
  });

  app.querySelector('[data-link-insert]').addEventListener('click', () => {
    const dialog = app.querySelector('[data-link-dialog]');
    const label = dialog.querySelector('[data-link-label]').value.trim() || (linkMode === 'citation' ? 'Source' : 'link');
    const url = dialog.querySelector('[data-link-url]').value.trim();
    if (!/^https?:\/\//i.test(url) && !url.startsWith('/')) { showToast('Enter a valid URL.'); return; }
    insertAtCursor('[', `](${url})`, label);
    dialog.close();
  });

  app.querySelector('[data-video-history-select]')?.addEventListener('change', event => {
    videoDiagnosticSelection = event.currentTarget.value;
    renderVideoDiagnostics();
  });
  app.querySelector('[data-video-check-status]')?.addEventListener('click', checkVideoDiagnosticStatus);
  app.querySelector('[data-video-copy-diagnostics]')?.addEventListener('click', copyVideoDiagnostics);
  app.querySelector('[data-video-use-upload]')?.addEventListener('click', placeRecoveredVideo);
  renderVideoDiagnostics();

  app.querySelector('[data-video-insert]').addEventListener('click', async () => {
    const dialog = app.querySelector('[data-video-dialog]');
    const fileInput = dialog.querySelector('[data-inline-video-file]');
    const urlInput = dialog.querySelector('[data-inline-video-url]');
    const captionInput = dialog.querySelector('[data-inline-video-caption]');
    const file = fileInput.files?.[0];
    const url = urlInput.value.trim();
    const caption = captionInput.value.trim();
    const button = dialog.querySelector('[data-video-insert]');

    button.disabled = true;
    button.textContent = file ? 'Uploading…' : 'Placing…';
    try {
      let placed = false;
      if (file) {
        placed = Boolean(await insertInlineVideo(file, caption, {place:visualMediaPlacement('video',dialog)}));
      } else if (url) {
        const markup = inlineVideoMarkup(url, caption);
        if (!markup) { showToast('Enter a valid direct video URL.'); return; }
        placed=placeWriterMedia('video',markup);
        if(placed)showToast('Video placed.');
      } else {
        showToast('Choose a video or enter a direct video URL.');
        return;
      }

      if (placed) {
        fileInput.value = '';
        urlInput.value = '';
        captionInput.value = '';
        window.setTimeout(() => dialog.close(), file ? 500 : 0);
      }
    } finally {
      button.disabled = false;
      button.textContent = 'Place video';
    }
  });

  app.querySelector('[data-youtube-insert]').addEventListener('click', () => {
    const dialog = app.querySelector('[data-youtube-dialog]');
    const id = youtubeId(dialog.querySelector('[data-youtube-url]').value.trim());
    if (!id) { showToast('I could not read that YouTube URL.'); return; }
    const title = dialog.querySelector('[data-youtube-title]').value.trim() || 'YouTube video';
    if(!placeWriterMedia('youtube',`<div class="article-video-embed"><iframe src="https://www.youtube.com/embed/${id}" title="${title.replace(/"/g,'&quot;')}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen loading="lazy"></iframe></div>`))return;
    dialog.close();
  });

  app.querySelector('[data-x-insert]').addEventListener('click', () => {
    const dialog = app.querySelector('[data-x-dialog]');
    const url = xStatusUrl(dialog.querySelector('[data-x-url]').value.trim());
    if (!url) { showToast('Paste a valid X or Twitter status URL.'); return; }
    if(!placeWriterMedia('x',`[EMBED X](${url})`))return;
    dialog.querySelector('[data-x-url]').value = '';
    dialog.close();
  });

  app.querySelector('[data-image-insert]').addEventListener('click', async () => {
    const dialog = app.querySelector('[data-image-dialog]');
    const file = dialog.querySelector('[data-inline-image-file]').files?.[0];
    const url = dialog.querySelector('[data-inline-image-url]').value.trim();
    const alt = dialog.querySelector('[data-inline-image-alt]').value.trim();
    const caption = dialog.querySelector('[data-inline-image-caption]').value.trim();
    const flow = dialog.querySelector('[data-inline-image-flow]').value;
    const align = dialog.querySelector('[data-inline-image-align]').value;
    const width = dialog.querySelector('[data-inline-image-width]').value;
    const options = { caption, flow, align, width };
    const button = dialog.querySelector('[data-image-insert]');
    button.disabled = true;
    button.textContent = file ? 'Uploading…' : 'Placing…';
    try {
      if(file){
        const place=visualMediaPlacement('image',dialog);
        const path=await insertInlineImage(file,alt,options,{place});
        if(!path)return;
      } else if(url){if(!placeWriterMedia('image',inlineImageMarkup(url,alt,options)))return;}
      else { showToast('Choose an image or enter an image URL.'); return; }
      dialog.querySelector('[data-inline-image-file]').value = '';
      dialog.querySelector('[data-inline-image-url]').value = '';
      dialog.querySelector('[data-inline-image-alt]').value = '';
      dialog.querySelector('[data-inline-image-caption]').value = '';
      dialog.querySelector('[data-inline-image-flow]').value = 'break';
      dialog.querySelector('[data-inline-image-align]').value = 'center';
      dialog.querySelector('[data-inline-image-width]').value = 'full';
      syncInlineImagePlacementControls(dialog);
      dialog.close();
    } finally {
      button.disabled = false;
      button.textContent = 'Place image';
    }
  });

  app.querySelector('[data-inline-image-flow]').addEventListener('change', event => {
    syncInlineImagePlacementControls(event.currentTarget.closest('[data-image-dialog]'));
  });

  app.querySelector('[data-html-insert]').addEventListener('click', () => {
    const dialog = app.querySelector('[data-html-dialog]');
    const code = dialog.querySelector('[data-html-code]').value.trim();
    if (!code) { showToast('Paste the HTML for the visual first.'); return; }
    if (/<script\b/i.test(code)) {
      const isXEmbed = /twitter-tweet|platform\.(?:twitter|x)\.com\/widgets\.js/i.test(code);
      showToast(isXEmbed
        ? 'Use the Tweet button instead and paste only the X/Twitter post URL.'
        : 'Script tags are not supported in article HTML visuals.', 5000);
      return;
    }
    const normalizedCode = normalizeHtmlVisual(code);
    const label = cleanHtmlLabel(dialog.querySelector('[data-html-label]').value || inferHtmlLabel(normalizedCode));

    if(crepeSession||pendingCrepeHtmlEdit||pendingCrepeInsertion?.type==='html'){
      if(editingHtmlBlockId){
        if(!commitCrepeHtmlEdit(editingHtmlBlockId,label,normalizedCode))return;
        showToast('HTML visual updated.');
      }else{
        if(!commitCrepeInsertion('html',label,normalizedCode))return;
        showToast('HTML visual inserted.');
      }
      setHtmlBlockPanel(false);
      renderHtmlBlockRail();
    } else if (editingHtmlBlockId && htmlBlocks.has(editingHtmlBlockId)) {
      const block = htmlBlocks.get(editingHtmlBlockId);
      block.label = label;
      block.code = normalizedCode;
      replaceHtmlToken(editingHtmlBlockId, htmlBlockToken(block));
      renderHtmlBlockRail();
      showToast('HTML visual updated.');
    } else {
      const id = htmlBlockId();
      const block = { id, label, code: normalizedCode };
      htmlBlocks.set(id, block);
      insertBlock(htmlBlockToken(block), { preserveScroll: true });
      setHtmlBlockPanel(false);
      renderHtmlBlockRail();
      showToast('HTML visual inserted. Open Visuals anytime to edit it.');
    }

    editingHtmlBlockId = '';
    dialog.close();
    scheduleAutosave();
    updatePreview();
  });

  app.querySelector('[data-html-delete]').addEventListener('click', () => {
    if (!editingHtmlBlockId || !htmlBlocks.has(editingHtmlBlockId)) return;
    if(crepeSession||pendingCrepeHtmlEdit){
      // Retain the payload in the canonical recovery map for native undo.
      if(!commitCrepeHtmlEdit(editingHtmlBlockId,'',null))return;
    }else{
      replaceHtmlToken(editingHtmlBlockId, '');
      htmlBlocks.delete(editingHtmlBlockId);
    }
    renderHtmlBlockRail();
    editingHtmlBlockId = '';
    app.querySelector('[data-html-dialog]').close();
    scheduleAutosave();
    updatePreview();
    showToast('HTML visual removed.');
  });

  const statsDialog=app.querySelector('[data-stats-dialog]');
  const taleDialog=app.querySelector('[data-tale-dialog]');

  ['a','b'].forEach(side => {
    installWriterFighterLookup(statsDialog.querySelector('[data-stats-fighter="' + side + '"]'),'stats',side);
    installWriterFighterLookup(taleDialog.querySelector(side === 'a' ? '[data-tale-a]' : '[data-tale-b]'),'tale',side);
  });

  statsDialog.querySelectorAll('[data-stats-fighter]').forEach(input=>input.addEventListener('input',()=>refreshStatsNameHeaders(statsDialog)));
  taleDialog.querySelectorAll('[data-tale-a],[data-tale-b]').forEach(input=>input.addEventListener('input',()=>refreshTaleNameHeaders(taleDialog)));
  statsDialog.addEventListener('click',event=>{
    const rowAction=event.target.closest('[data-structured-action]');
    if(rowAction){applyStructuredRowAction(rowAction);return;}
    const preset=event.target.closest('[data-stats-preset]')?.dataset.statsPreset;
    if(preset==='ufc'){renderComparisonRows(statsDialog.querySelector('[data-stats-row-list]'),[],statsDefaultRowLabels);return;}
    if(preset==='blank'){renderComparisonRows(statsDialog.querySelector('[data-stats-row-list]'),[]);return;}
    if(event.target.closest('[data-stats-add-row]')) appendComparisonRow(statsDialog.querySelector('[data-stats-row-list]'));
  });

  taleDialog.addEventListener('click',event=>{
    const rowAction=event.target.closest('[data-structured-action]');
    if(rowAction){applyStructuredRowAction(rowAction);return;}
    if(event.target.closest('[data-tale-rows-reset]')){renderComparisonRows(taleDialog.querySelector('[data-tale-row-list]'),[],taleDefaultRowLabels);return;}
    if(event.target.closest('[data-tale-row-add]')){appendComparisonRow(taleDialog.querySelector('[data-tale-row-list]'));return;}
    const formSide=event.target.closest('[data-tale-form-add]')?.dataset.taleFormAdd;
    if(formSide) appendRecentRow(taleDialog.querySelector('[data-tale-form-list="'+formSide+'"]'));
  });

  app.querySelector('[data-stats-insert]').addEventListener('click',()=>{
    const fighterA=statsDialog.querySelector('[data-stats-fighter="a"]').value.trim();
    const fighterB=statsDialog.querySelector('[data-stats-fighter="b"]').value.trim();
    const rows=collectComparisonRows(statsDialog.querySelector('[data-stats-row-list]'));
    if(!rows.length){showToast('Add at least one stat row.');return;}
    const cfg={
      version:3,
      fighterA,
      fighterB,
      rankA:statsDialog.querySelector('[data-stats-meta-rank="a"]').value.trim(),
      rankB:statsDialog.querySelector('[data-stats-meta-rank="b"]').value.trim(),
      rows,
      sourceA:fighterSourceMeta(statsDialog.querySelector('[data-stats-fighter="a"]')),
      sourceB:fighterSourceMeta(statsDialog.querySelector('[data-stats-fighter="b"]'))
    };
    const label=fighterA&&fighterB?fighterA+' vs. '+fighterB+' · Stats':'Fight Stats';
    if (saveStructuredBlock('stats',label,buildStatsVisual(cfg))) statsDialog.close();
  });

  app.querySelector('[data-tale-insert]').addEventListener('click',()=>{
    const collect=side=>({
      name:taleDialog.querySelector(side==='a'?'[data-tale-a]':'[data-tale-b]').value.trim(),
      division:taleDialog.querySelector('[data-tale-division="'+side+'"]').value.trim(),
      rank:taleDialog.querySelector('[data-tale-meta-rank="'+side+'"]').value.trim(),
      odds:taleDialog.querySelector('[data-tale-odds="'+side+'"]').value.trim(),
      last5:taleDialog.querySelector('[data-tale-last5="'+side+'"]').value.trim(),
      image:taleDialog.querySelector('[data-tale-image-path="'+side+'"]').value.trim(),
      portrait:{
        x:Number(taleDialog.querySelector('[data-tale-image-x="'+side+'"]').value||50),
        y:Number(taleDialog.querySelector('[data-tale-image-y="'+side+'"]').value||50),
        zoom:Math.max(100,Number(taleDialog.querySelector('[data-tale-image-zoom="'+side+'"]').value||100))
      },
      recent:collectRecentRows(taleDialog.querySelector('[data-tale-form-list="'+side+'"]')),
      opponentsRecord:taleDialog.querySelector('[data-tale-opponents-record="'+side+'"]').value.trim(),
      opponentsPct:taleDialog.querySelector('[data-tale-opponents-pct="'+side+'"]').value.trim(),
      opponentQuality:JSON.parse(taleDialog.dataset['taleQuality'+side.toUpperCase()]||'null'),
      source:fighterSourceMeta(taleDialog.querySelector(side==='a'?'[data-tale-a]':'[data-tale-b]'))
    });
    const cfg={version:6,a:collect('a'),b:collect('b'),rows:collectComparisonRows(taleDialog.querySelector('[data-tale-row-list]'))};
    cfg.eventDate=cfg.a.source?.bookingDate||cfg.b.source?.bookingDate||'';
    const previousTale = structuredMeta(htmlBlocks.get(editingStructuredBlockId)?.code);
    if (previousTale?.type === 'tale') {
      for (const side of ['a','b']) {
        const original = previousTale.config[side] || {};
        const edited = cfg[side];
        if (edited.opponentQuality === null && !Object.hasOwn(original,'opponentQuality')) {
          delete edited.opponentQuality;
        }
      }
    }
    if(!cfg.a.name||!cfg.b.name){showToast('Add both fighter names.');return;}
    if(!cfg.rows.length) cfg.rows=normalizeComparisonRows([],taleDefaultRowLabels);
    if (saveStructuredBlock('tale',cfg.a.name+' vs. '+cfg.b.name,buildTaleVisual(cfg))) taleDialog.close();
  });

  app.querySelector('[data-picks-manager-save]')?.addEventListener('click', savePicksManager);
  app.querySelector('[data-matchups-list]')?.addEventListener('click', handleWriterMatchupAction);

  app.querySelector('[data-pick-insert]').addEventListener('click', () => {
    const dialog = app.querySelector('[data-pick-dialog]');
    const cfg = {
      fighter: dialog.querySelector('[data-pick-fighter]').value.trim(),
      method: dialog.querySelector('[data-pick-method]').value,
      round: dialog.querySelector('[data-pick-round]').value,
      note: dialog.querySelector('[data-pick-note]').value.trim(),
      officialResult: dialog.querySelector('[data-pick-official-result]')?.value.trim() || '',
      outcome: dialog.querySelector('[data-pick-outcome]')?.value || ''
    };
    if (!cfg.fighter) { showToast('Add the fighter you are picking.'); return; }
    if (saveStructuredBlock('pick', 'Pick · ' + cfg.fighter, buildPickVisual(cfg))) dialog.close();
  });

  async function uploadTalePortrait(side, file) {
    if (!file?.type?.startsWith('image/')) return;
    if (!githubCredential) {
      showToast('Connect GitHub before uploading fighter portraits.', 5000);
      if (!connectDialog.open) connectDialog.showModal();
      return;
    }
    const dialog = app.querySelector('[data-tale-dialog]');
    const localUrl = URL.createObjectURL(file);
    taleImagePreview(side, localUrl);
    try {
      const fighterName = dialog.querySelector(side === 'a' ? '[data-tale-a]' : '[data-tale-b]').value.trim();
      const ext = file.name.match(/\.[^.]+$/)?.[0] || '.jpg';
      const preferred = (slugify(fighterName || ('fighter-' + side)) || ('fighter-' + side)) + '-' + side + ext;
      const path = await uploadAsset(file, preferred);
      dialog.querySelector('[data-tale-image-path="' + side + '"]').value = path;
      taleImagePreview(side);
      showToast('Fighter portrait uploaded.');
    } catch (error) {
      showToast('Portrait upload failed: ' + error.message, 6000);
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(localUrl), 1000);
    }
  }

  ['a','b'].forEach(side => {
    const dialog = app.querySelector('[data-tale-dialog]');
    const drop = dialog.querySelector('[data-tale-image-drop="' + side + '"]');
    const file = dialog.querySelector('[data-tale-image-file="' + side + '"]');
    const path = dialog.querySelector('[data-tale-image-path="' + side + '"]');
    const image = dialog.querySelector('[data-tale-image-preview="' + side + '"]');

    drop.addEventListener('click', () => {
      // Once a portrait exists, single-click is reserved for drag positioning.
      // Double-click remains the replace-image shortcut.
      if (image.hidden) file.click();
    });
    drop.addEventListener('dblclick', event => {
      if (!image.hidden) {
        event.preventDefault();
        file.click();
      }
    });
    drop.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); file.click(); }
    });
    ['dragenter','dragover'].forEach(type => drop.addEventListener(type, event => {
      if (![...(event.dataTransfer?.items || [])].some(item => item.type.startsWith('image/'))) return;
      event.preventDefault();
      drop.classList.add('is-dragging');
    }));
    ['dragleave','drop'].forEach(type => drop.addEventListener(type, () => drop.classList.remove('is-dragging')));
    drop.addEventListener('drop', event => {
      const portrait = [...(event.dataTransfer?.files || [])].find(item => item.type.startsWith('image/'));
      if (!portrait) return;
      event.preventDefault();
      uploadTalePortrait(side, portrait);
    });
    file.addEventListener('change', () => {
      if (file.files?.[0]) uploadTalePortrait(side, file.files[0]);
    });
    path.addEventListener('input', () => taleImagePreview(side));
    ['x','y','zoom'].forEach(axis => {
      dialog.querySelector('[data-tale-image-' + axis + '="' + side + '"]').addEventListener('input', () => taleImagePreview(side));
    });

    let dragState = null;
    drop.addEventListener('pointerdown', event => {
      if (image.hidden || event.button !== 0) return;
      event.preventDefault();
      drop.setPointerCapture?.(event.pointerId);
      dragState = {
        pointerId:event.pointerId,
        x:event.clientX,
        y:event.clientY,
        startX:Number(dialog.querySelector('[data-tale-image-x="' + side + '"]').value || 50),
        startY:Number(dialog.querySelector('[data-tale-image-y="' + side + '"]').value || 50),
        rect:drop.getBoundingClientRect()
      };
      drop.classList.add('is-positioning');
    });
    drop.addEventListener('pointermove', event => {
      if (!dragState || event.pointerId !== dragState.pointerId) return;
      const xInput = dialog.querySelector('[data-tale-image-x="' + side + '"]');
      const yInput = dialog.querySelector('[data-tale-image-y="' + side + '"]');
      const dx=((event.clientX-dragState.x)/Math.max(1,dragState.rect.width))*100;
      const dy=((event.clientY-dragState.y)/Math.max(1,dragState.rect.height))*100;
      xInput.value=String(Math.round(Math.max(0,Math.min(100,dragState.startX+dx))));
      yInput.value=String(Math.round(Math.max(0,Math.min(100,dragState.startY+dy))));
      taleImagePreview(side);
    });
    const stopDrag = event => {
      if (!dragState || (event?.pointerId != null && event.pointerId !== dragState.pointerId)) return;
      drop.classList.remove('is-positioning');
      dragState=null;
    };
    drop.addEventListener('pointerup',stopDrag);
    drop.addEventListener('pointercancel',stopDrag);
  });

  app.querySelector('[data-conflict-reload]').addEventListener('click', () => {
    if (!window.confirm('Replace your local changes with the newer GitHub copy? Cancel to copy or download your current draft first.')) return;
    conflictDialog.close();
    loadArticle(currentPath, { force: true, discardLocal: true });
  });
  app.querySelector('[data-conflict-overwrite]').addEventListener('click', () => {
    conflictDialog.close();
    if (pendingRemoteSha) currentSha = pendingRemoteSha;
    const mode = pendingConflictMode || 'save';
    pendingRemoteSha = '';
    pendingConflictMode = '';
    saveArticle(mode, { skipConflict: true });
  });

  const dropzone = app.querySelector('[data-editor-dropzone]');
  const dropHint = app.querySelector('[data-drop-hint]');
  ['dragenter','dragover'].forEach(type => dropzone.addEventListener(type, event => {
    if ([...(event.dataTransfer?.items || [])].some(item => item.type.startsWith('image/') || item.type.startsWith('video/'))) {
      event.preventDefault();
      dropHint.hidden = false;
    }
  }));
  ['dragleave','drop'].forEach(type => dropzone.addEventListener(type, () => { dropHint.hidden = true; }));
  dropzone.addEventListener('drop', async event => {
    const files = [...(event.dataTransfer?.files || [])];
    const file = files.find(item => item.type.startsWith('video/')) || files.find(item => item.type.startsWith('image/'));
    if (!file) return;
    event.preventDefault();
    // A drop outside the visual surface must not edit its hidden source.
    if(crepeSession){showToast('Drop directly inside the visual editor.');return;}
    bodyEditor.focus();
    if (file.type.startsWith('video/')) await insertInlineVideo(file);
    else await insertInlineImage(file);
  });

  bodyEditor.addEventListener('paste', event => {
    const clipboardImage = clipboardImageFile(event.clipboardData);
    if (clipboardImage) {
      event.preventDefault();
      event.stopImmediatePropagation();
      insertClipboardImage(clipboardImage);
      return;
    }

    const pasted = event.clipboardData?.getData('text/plain')?.trim() || '';
    if (!/<(?:section|article|div|table|figure|style|aside|details|svg)\b/i.test(pasted)) return;
    if (/<script\b/i.test(pasted)) { event.preventDefault(); showToast('Script tags are not supported in article HTML visuals.', 5000); return; }
    event.preventDefault();
    const normalizedCode = normalizeHtmlVisual(pasted);
    const id = htmlBlockId();
    const block = { id, label: inferHtmlLabel(normalizedCode), code: normalizedCode };
    htmlBlocks.set(id, block);
    insertBlock(htmlBlockToken(block), { preserveScroll: true });
    setHtmlBlockPanel(false);
    renderHtmlBlockRail();
    showToast('HTML visual added. Open Visuals anytime to edit it.');
  });

  bodyEditor.addEventListener('dblclick', () => {
    const active = htmlBlockAtCursor();
    if (!active) return;
    if (openStructuredBlockById(active.block.id)) return;
    openHtmlDialog(active.block.id);
  });

  htmlBlockPanelToggle?.addEventListener('click', () => {
    setHtmlBlockPanel(!htmlBlockPanelOpen, { focus: !htmlBlockPanelOpen });
  });

  if (htmlBlockRail) htmlBlockRail.addEventListener('click', event => {
    if (event.target.closest('[data-html-block-panel-close]')) {
      setHtmlBlockPanel(false);
      htmlBlockPanelToggle?.focus();
      return;
    }
    const deleteButton = event.target.closest('[data-html-block-delete]');
    if (deleteButton) {
      deleteHtmlBlockById(deleteButton.dataset.htmlBlockDelete);
      return;
    }
    const button = event.target.closest('[data-html-block-edit]');
    if (!button) return;
    openHtmlBlockById(button.dataset.htmlBlockEdit);
  });

  if (splitter) {
    splitter.addEventListener('pointerdown', event => {
      if (workspace.dataset.viewMode !== 'split' || window.innerWidth <= 1100) return;
      event.preventDefault();
      splitter.setPointerCapture?.(event.pointerId);
      document.body.classList.add('writer-is-resizing');
      const rect = workspace.getBoundingClientRect();
      const move = moveEvent => {
        const percent = ((moveEvent.clientX - rect.left) / rect.width) * 100;
        applySplitRatio(percent);
      };
      const finish = () => {
        splitter.removeEventListener('pointermove', move);
        splitter.removeEventListener('pointerup', finish);
        splitter.removeEventListener('pointercancel', finish);
        document.body.classList.remove('writer-is-resizing');
        applySplitRatio(splitRatio, { persist: true });
      };
      splitter.addEventListener('pointermove', move);
      splitter.addEventListener('pointerup', finish);
      splitter.addEventListener('pointercancel', finish);
    });
    splitter.addEventListener('keydown', event => {
      if (!['ArrowLeft','ArrowRight','Home'].includes(event.key)) return;
      event.preventDefault();
      if (event.key === 'Home') applySplitRatio(50, { persist: true });
      else applySplitRatio(splitRatio + (event.key === 'ArrowRight' ? 2 : -2), { persist: true });
    });
  }

  bodyEditor.addEventListener('keydown', event => {
  const modifier = event.metaKey || event.ctrlKey;
  const key = event.key.toLowerCase();
  if (modifier && key === 'b') { event.preventDefault(); handleSimpleInsert('bold'); return; }
  if (modifier && key === 'i') { event.preventDefault(); handleSimpleInsert('italic'); return; }
  if (modifier && key === 'k') { event.preventDefault(); openTool('link'); return; }
  if (event.key === 'Tab' && !modifier) {
    event.preventDefault();
    insertAtCursor('  ');
    return;
  }
  if (event.key === 'Enter') {
    const command = removeSlashCommand();
    if (command) {
      event.preventDefault();
      if (command === 'divider') handleSimpleInsert('divider');
      else openTool(command === 'pick' ? 'prediction' : command);
    }
  }
});

window.addEventListener('keydown', event => {
  if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 's') return;
  event.preventDefault();
  if (!editorView.hidden) saveArticle('save');
});

window.addEventListener('beforeunload', event => {
  if (!dirty) return;
  persistLocalAutosave();
  event.preventDefault();
  event.returnValue = '';
});
window.addEventListener('pagehide', persistLocalAutosave);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') persistLocalAutosave();
});

// A browser-local recovery copy is already saved shortly after every edit.
// Once per minute, also persist changed unpublished articles to GitHub.
const WRITER_CLOUD_AUTOSAVE_INTERVAL_MS = 60 * 1000;
window.setInterval(() => {
  if (editorView.hidden || !dirty || !githubCredential || currentPublished || !currentPath ||
    saveInFlight || imageUploadInFlight || videoUploadInFlight || conflictDialog.open) return;
  // Incomplete new articles stay safe in local storage until they can be saved.
  try { validateForSave('save'); } catch { return; }
  void saveArticle('save', { automatic: true });
}, WRITER_CLOUD_AUTOSAVE_INTERVAL_MS);

window.addEventListener('matlock-writer:auth', () => {
  setPublishingControls(true);
  void loadLibrary({ hydrate: true }).then(() => {
    if (app.dataset.writerScreen === 'media') void loadMediaLibrary({ force: true });
  });
});
window.addEventListener('matlock-writer:auth-expired', () => setPublishingControls(false));

  initializeWriterPositionMemory();
  fields.date.value = today();
  fields.category.value = 'Breakdown';
  fields.imagePosition.value = 'center center';
  restoreSplitRatio();
  updatePreview();
  updateSaveButtonLabel();
  loadLibrary({ hydrate: false });

  async function routeFromLocation({ fromPopState = false } = {}) {
    if (saveInFlight && fromPopState) {
      writerSaveNavigationBlocked();
      setWriterRoute(currentPath ? 'article' : 'new', { path: currentPath, replace: true });
      return;
    }
    const params = new URLSearchParams(location.search);
    const path = params.get('path');
    const wantsNew = params.get('new') === '1';
    const wantsMedia = params.get('media') === '1';

    if (fromPopState && !preserveDraftBeforeNavigation()) {
      setWriterRoute(currentPath ? 'article' : 'new', { path: currentPath, replace: true });
      return;
    }

    if (path && /^_posts\/.+\.md$/i.test(path)) {
      await loadArticle(path, { force: fromPopState });
      return;
    }

    if (wantsNew) {
      if (!resumeLocalNewDraft({ updateRoute: false })) {
        resetNewArticle({ updateRoute: false, allowExistingLocal: true });
      }
      return;
    }

    if (wantsMedia) {
      showMediaLibrary({ updateRoute: false });
      return;
    }

    showLibrary({ updateRoute: false, skipDirtyCheck: true });
  }

  window.addEventListener('popstate', () => { void routeFromLocation({ fromPopState: true }); });
  void routeFromLocation();
})();
