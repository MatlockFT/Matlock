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

