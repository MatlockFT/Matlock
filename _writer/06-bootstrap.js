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
  let pendingCrepeManager = null;
  let pendingCrepeFind = null;
  let pendingCrepeLink = null;
  let capturedCrepeLink = null;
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
  const crepeLinkTools = new Set(['link','citation']);
  const crepeManagerTools = new Set(['matchups','picks-manager']);
  function beginCrepeManager(kind){
    pendingCrepeManager=null;
    if(!crepeSession)return true;
    const session=crepeSession;
    guardCrepeHost();
    if(crepeSession!==session)return false;
    pendingCrepeManager={session,kind,state:session.state};
    return true;
  }
  function validateCrepeManager(kind){
    if(!crepeSession&&!pendingCrepeManager)return true;
    const pending=pendingCrepeManager,session=crepeSession;
    if(pending&&session&&pending.session===session&&pending.kind===kind&&
       equalCrepeState(pending.state,session.state)&&equalCrepeState(canonicalCrepeState(),session.state))return true;
    showToast('The article changed. Close and reopen this manager.',6500);return false;
  }
  function commitCrepePickResults(updates){
    if(!validateCrepeManager('picks-manager')||!crepeSession)return false;
    const session=crepeSession;
    try{
      const edits=updates.map(update=>{
        const plan=session.api.prepareHtmlEdit(update.id);
        return {plan,token:plan.token,code:update.code};
      });
      const next=session.api.editHtmlGraphics(edits);
      if(!equalCrepeState(canonicalCrepeState(),next))throw new Error('Pick results did not synchronize.');
      updatePreview();scheduleAutosave();return true;
    }catch(error){console.error('Visual pick results:',error);showToast(error.message,6500);return false;}
  }
  function prepareCrepeLinkDialog(){
    pendingCrepeLink=null;
    const session=crepeSession;
    guardCrepeHost();
    if(!session||session!==crepeSession)return null;
    try{
      const captured=capturedCrepeLink;
      capturedCrepeLink=null;
      const plan=captured?.session===session&&equalCrepeState(captured.state,session.state)
        ?captured.plan:session.api.prepareLink();
      pendingCrepeLink={session,plan};
      return plan;
    }catch(error){showToast(error.message,6500);return null;}
  }
  function commitCrepeLink(label,url){
    const pending=pendingCrepeLink,session=crepeSession;
    if(!pending||!session||pending.session!==session||
       !equalCrepeState(canonicalCrepeState(),session.state)){
      showToast('The article changed. Reopen the link dialog.',6500);return false;
    }
    try{
      const next=session.api.applyLink(pending.plan,label,url);
      if(!equalCrepeState(canonicalCrepeState(),next))throw new Error('Link did not synchronize.');
      pendingCrepeLink=null;
      updatePreview();scheduleAutosave();return true;
    }catch(error){console.error('Visual link:',error);showToast(error.message,6500);return false;}
  }
  function prepareCrepeInsertion(type,coords,managedAnchor=null) {
    pendingCrepeInsertion = null;
    if (!crepeSession) return true;
    const session=crepeSession;
    guardCrepeHost();
    if (crepeSession!==session) return false;
    try {
      const anchor=managedAnchor||session.api.prepareGraphicInsertion(coords);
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
  function publishCrepeNavigation(context){
    app.dispatchEvent(new CustomEvent('matlock-writer:visual-context',{detail:context}));
  }
  function restoreVisualWriterAutoCorrect(change){
    const session=crepeSession;
    if(!session||change.session!==session||!equalCrepeState(change.state,session.state)||
       !equalCrepeState(canonicalCrepeState(),session.state))return false;
    try{
      const next=session.api.restoreAutoCorrection(change.plan);
      if(!equalCrepeState(canonicalCrepeState(),next))throw new Error('Correction undo did not synchronize.');
      session.api.focus();return true;
    }catch(error){console.warn('Visual autocorrect undo:',error);return false;}
  }
  function leaveCrepe(message = '') {
    if(crepeSession)clearWriterAutoCorrectChange();
    pendingDefaultCrepe=false;
    pendingCrepeMediaEdit=null;
    if(crepeMediaEditDialog?.open)crepeMediaEditDialog.close();
    capturedCrepeLink=null;
    if(pendingCrepeFind){
      pendingCrepeFind=null;
      const dialog=app.querySelector('[data-wordtools-find-dialog]');
      if(dialog?.open)dialog.close();
    }
    if(pendingCrepeManager){
      pendingCrepeManager=null;
      for(const selector of ['[data-matchups-dialog]','[data-picks-manager-dialog]']){
        const dialog=app.querySelector(selector);
        if(dialog?.open)dialog.close();
      }
    }
    if(pendingCrepeLink){
      pendingCrepeLink=null;
      const dialog=app.querySelector('[data-link-dialog]');
      if(dialog?.open)dialog.close();
    }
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
    publishCrepeNavigation(null);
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
    if(writerAutoCorrectLastChange?.visual&&!equalCrepeState(writerAutoCorrectLastChange.state,next))
      clearWriterAutoCorrectChange();
    if(writerAutoCorrectEnabled)scheduleWriterAutoCorrectFighterRefresh();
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
    const positionInteraction=writerPositionInteraction;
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
        onNavigation: context=>{
          if(crepeSession&&generation===crepeGeneration)publishCrepeNavigation(context);
        },
        suggestCorrection: before=>{
          const session=crepeSession;
          if(!session||generation!==crepeGeneration||!equalCrepeState(canonicalCrepeState(),session.state))return null;
          return writerAutoCorrectCandidate(before);
        },
        onCorrection: plan=>{
          const session=crepeSession;
          if(!session||generation!==crepeGeneration||!equalCrepeState(canonicalCrepeState(),session.state))return;
          writerAutoCorrectRecordChange({original:plan.original,replacement:plan.replacement,visual:true,session,state:session.state,plan});
        },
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
      clearWriterAutoCorrectChange();
      crepeSession={api,state:initial}; bodyEditor.hidden=true; app.dataset.crepeActive='true';
      if(writerAutoCorrectEnabled)scheduleWriterAutoCorrectFighterRefresh(0);
      publishCrepeNavigation(api.readNavigationContext());
      app.dataset.writerEditorMode='visual';
      crepeRoot.style.visibility=''; crepeToggle.textContent='Markdown editor'; crepeToggle.title='Switch to Markdown editing'; crepeToggle.setAttribute('aria-pressed','true');
      if (crepeThemeToggle) crepeThemeToggle.hidden=false;
      if (workspace.dataset.viewMode==='preview') app.querySelector('[data-view="write"]')?.click();
      if(positionInteraction===writerPositionInteraction)
        restoreWriterPosition({preview:false});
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
      saveWriterPositionNow();
      if(crepeSession) {
        chooseEditorMode('markdown');leaveCrepe();
        restoreWriterPosition({focus:false,preview:false});
      }else {chooseEditorMode('visual'); void enterCrepe();}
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
    // Preserve the visual selection while opening the existing link dialog.
    app.addEventListener('pointerdown',event=>{
      capturedCrepeLink=null;
      const session=crepeSession;
      if(!session||!crepeLinkTools.has(event.target.closest('[data-tool]')?.dataset.tool))return;
      try{
        capturedCrepeLink={session,state:session.state,plan:session.api.prepareLink()};
      }catch(error){console.debug('Visual link selection:',error.message);}
    },true);
    app.addEventListener('mousedown',event=>{
      if(crepeSession&&crepeLinkTools.has(event.target.closest('[data-tool]')?.dataset.tool))event.preventDefault();
    },true);
    // The existing outline UI sends live native heading positions in visual
    // mode. No source edits or changes to the hidden textarea are needed.
    app.addEventListener('matlock-writer:visual-outline-jump',event=>{
      const session=crepeSession;
      guardCrepeHost();
      if(!session||session!==crepeSession)return;
      try{
        if(workspace.dataset.viewMode==='preview')app.querySelector('[data-view="split"]')?.click();
        session.api.focusOutlineHeading(event.detail);
        publishCrepeNavigation(session.api.readNavigationContext());
      }catch(error){
        showToast(error.message,5000);
        publishCrepeNavigation(session.api.readNavigationContext());
      }
    });
    app.addEventListener('matlock-writer:visual-preview-heading',event=>{
      const session=crepeSession;
      if(!session||!equalCrepeState(canonicalCrepeState(),session.state))return;
      const headings=session.api.readNavigationContext().headings;
      const displayed=event.detail?.headings||[];
      // Match the complete ordered heading list, including duplicate
      // titles. Never jump into a graphic or a mismatched document.
      const same=(a,b)=>a.level===b.level&&a.text.trim().replace(/\s+/g,' ')===b.text.trim().replace(/\s+/g,' ');
      if(headings.length!==displayed.length||!headings.every((h,i)=>same(h,displayed[i])))return;
      const heading=headings[event.detail.index];
      if(heading)app.dispatchEvent(new CustomEvent('matlock-writer:visual-outline-jump',{detail:heading}));
    });
    app.addEventListener('matlock-writer:visual-find-open',event=>{
      const session=crepeSession;
      guardCrepeHost();
      if(!session||session!==crepeSession)return;
      pendingCrepeFind={session,state:session.state};
      event.detail.result={selected:session.api.readNavigationContext().selectedText};
    });
    app.addEventListener('matlock-writer:visual-find-action',event=>{
      const pending=pendingCrepeFind,session=crepeSession,request=event.detail;
      if(!pending||!session||pending.session!==session||
        !equalCrepeState(pending.state,session.state)||!equalCrepeState(canonicalCrepeState(),session.state)){
        request.error='The article changed. Close and reopen Find & Replace.';return;
      }
      try{
        const result=session.api.visualFind(request.operation,request.pattern,request.replacement,request.fromStart);
        if(result.state&&!equalCrepeState(canonicalCrepeState(),result.state))throw new Error('Replacement did not synchronize.');
        pending.state=session.state;
        request.result=result;
      }catch(error){console.error('Visual find:',error);request.error=error.message;}
    });
    app.addEventListener('matlock-writer:visual-find-close',()=>{
      const pending=pendingCrepeFind;
      pendingCrepeFind=null;
      if(pending?.session===crepeSession&&crepeSession)crepeSession.api.focus();
    });
    // Other cursor-based tools must not use the hidden source caret.
    app.addEventListener('click',event=>{
      const control=event.target.closest('[data-insert],[data-tool],[data-html-block-edit],[data-html-block-delete],[data-wordtool],[data-wordtools-outline-offset]');
      const layoutTool=control && (['focus','fullscreen','outline','outline-close','find'].includes(control.dataset.wordtool)||control.hasAttribute('data-wordtools-outline-offset'));
      if(!crepeSession && control && !layoutTool) keepCurrentMarkdown();
      if(crepeSession && control && !layoutTool && !crepeStructuredTools.has(control.dataset.tool) && !crepeMediaTools.has(control.dataset.tool) && !crepeLinkTools.has(control.dataset.tool) && !crepeManagerTools.has(control.dataset.tool)) {
        event.stopImmediatePropagation(); event.preventDefault();
        showToast('Switch to Markdown editor to use this insertion tool.');
      }
    },true);
    for(const kind of crepeManagerTools){
      const dialog=app.querySelector(kind==='matchups'?'[data-matchups-dialog]':'[data-picks-manager-dialog]');
      dialog?.addEventListener('close',()=>{
        if(!dialog.open&&pendingCrepeManager?.kind===kind)pendingCrepeManager=null;
      });
    }
    for (const selector of ['[data-tale-dialog]','[data-stats-dialog]','[data-pick-dialog]','[data-image-dialog]','[data-video-dialog]','[data-youtube-dialog]','[data-x-dialog]','[data-html-dialog]','[data-link-dialog]']) {
      const dialog=app.querySelector(selector);
      dialog?.addEventListener('close',()=>{
        if(!dialog.open){
          pendingCrepeInsertion=null;
          if(selector==='[data-html-dialog]')pendingCrepeHtmlEdit=null;
          if(selector==='[data-link-dialog]')pendingCrepeLink=null;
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
  app.querySelectorAll('button[data-preview-size]').forEach(button => button.addEventListener('click', () => {
    previewFrame.dataset.previewSize = button.dataset.previewSize;
    app.querySelectorAll('button[data-preview-size]').forEach(btn => btn.setAttribute('aria-pressed', String(btn === button)));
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
    if (!validWriterLinkUrl(url)) { showToast('Enter a valid URL.'); return; }
    if(crepeSession||pendingCrepeLink){
      if(!commitCrepeLink(label,url))return;
      dialog.close();crepeSession?.api.focus();
    }else{
      insertAtCursor('[', `](${url})`, label);
      dialog.close();
    }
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
      if (workspace.dataset.viewMode !== 'split' || window.innerWidth <= 1100 || event.button!==0) return;
      const width=workspace.getBoundingClientRect().width;
      if(!width)return;
      event.preventDefault();
      splitter.setPointerCapture?.(event.pointerId);
      document.body.classList.add('writer-is-resizing');
      const startX=event.clientX,startRatio=splitRatio,pointerId=event.pointerId;
      const move = moveEvent => {
        if(moveEvent.pointerId!==pointerId)return;
        applySplitRatio(startRatio+(moveEvent.clientX-startX)/width*100);
      };
      const finish = finishEvent => {
        if(finishEvent.pointerId!==pointerId)return;
        splitter.removeEventListener('pointermove', move);
        splitter.removeEventListener('pointerup', finish);
        splitter.removeEventListener('pointercancel', finish);
        splitter.removeEventListener('lostpointercapture', finish);
        document.body.classList.remove('writer-is-resizing');
        applySplitRatio(splitRatio, { persist: true });
      };
      splitter.addEventListener('pointermove', move);
      splitter.addEventListener('pointerup', finish);
      splitter.addEventListener('pointercancel', finish);
      splitter.addEventListener('lostpointercapture', finish);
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
  if (!editorView.hidden && !app.querySelector('dialog[open]')) saveArticle('save');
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
