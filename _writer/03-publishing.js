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
    // Preserve the active surface's coordinates under the newly saved
    // article path, without carrying the browser-only draft's key forward.
    currentPath = path;
    saveWriterPositionNow();
    if(wasNewArticle)clearWriterPositionFor('new');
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

