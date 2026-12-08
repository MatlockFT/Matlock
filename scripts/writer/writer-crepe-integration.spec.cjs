const {test,expect}=require('@playwright/test');
const fs=require('node:fs'),path=require('node:path');
const {startWriterFixture}=require('./writer-preview-fixture.cjs');
let fixture;
const mediaSamples=[
 '<figure class="article-inline-image article-inline-image--break article-inline-image--center article-inline-image--full" data-writer-media-id="qa-image" data-media-flow="break" data-media-align="center" data-media-width="100" style="--media-width:100%;">\n  <img src="/assets/uploads/qa-existing.png" alt="Original &amp; exact" loading="lazy">\n  <figcaption>Original image credit.</figcaption>\n</figure>',
 '<figure class="article-inline-video article-inline-video--break article-inline-video--center" data-writer-media-id="qa-video" data-media-flow="break" data-media-align="center" data-media-width="100" style="--media-width:100%;">\n  <div class="article-inline-video-stage">\n    <video loop muted playsinline preload="none" src="https://example.com/original.mp4" aria-label="Original video"></video>\n  </div>\n  <figcaption>Original video credit.</figcaption>\n</figure>',
 '<div class="article-video-embed"><iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ" title="Original video" allowfullscreen loading="lazy"></iframe></div>',
 '[EMBED X](https://x.com/MMAMatlock/status/2100109052697051428)'
];
const article=fs.readFileSync(path.join(__dirname,'../../_posts/2026-11-12-ufc-335-oliveira-vs-lopes.md'),'utf8');
const sections=[...article.matchAll(/<section\b[\s\S]*?<\/section>/gi)].map(m=>m[0]);
const cards=['tale','stats','pick'].map(type=>sections.find(code=>code.includes('data-writer-block="'+type+'"')));
test.beforeAll(async()=>{
 fixture=process.env.WRITER_CREPE_BASE_URL
   ? {origin:new URL(process.env.WRITER_CREPE_BASE_URL).origin,close:async()=>{}}
   : await startWriterFixture();
});
test.afterAll(async()=>{await fixture.close()});
const fullBody=article.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/,'').replace(/\r\n?/g,'\n');
test.beforeEach(async({page},testInfo)=>{
 expect(cards.every(Boolean)).toBe(true);
 await page.route('**/*',route=>new URL(route.request().url()).origin===fixture.origin?route.continue():route.abort());
 // Seed the intended draft before Writer boots. Replacing localStorage while
 // a different dirty draft is open is invalid: pagehide correctly saves it.
 const body=testInfo.title.startsWith('full UFC 335')
   ? fullBody : testInfo.title.startsWith('default visual autocorrect')
    ? '## Charles Oliveira vs. Diego Lopes\n\nOpening paragraph.\n\n'+cards[0]+'\n\nClosing paragraph.\n\n`teh` is code.\n'
    : testInfo.title.startsWith('default visual find')
    ? '## Alpha fight\n\nAlpha fighter opens. **Alpha** closes. [Alpha](https://example.com/Alpha) and Alphabet.\n\n'+cards[0]+'\n\n'+mediaSamples[0]+'\n\nalpha fighter ends.\n\n`Alpha` is code.\n'
    : testInfo.title.startsWith('default visual outline')
    ? '## First fight\n\nOpening paragraph.\n\n'+cards[0]+'\n\n### Notes\n\nFirst detail.\n\n## Second fight\n\n### Notes\n\nClosing paragraph.\n'
    : testInfo.title.startsWith('default visual fight managers')
    ? '## QA Fighter A vs. QA Fighter B\n\n'+cards[0]+'\n\nFirst fight prose.\n\n'+cards[2]+'\n\n---\n\n## QA Fighter C vs. QA Fighter D\n\nSecond fight prose.\n\n'+cards[2]+'\n'
    : 'Opening paragraph.\n\n'+cards.join('\n\n')+'\n\nClosing paragraph.\n'+
     (testInfo.title.startsWith('default visual media restores')?'\n'+mediaSamples.join('\n\n')+'\n':'');
 await page.addInitScript(({body,defaults})=>{
  if(!defaults){
   if(!localStorage.getItem('matlock-writer:editor-mode'))localStorage.setItem('matlock-writer:editor-mode','markdown');
   if(!localStorage.getItem('mma-writer-view-mode'))localStorage.setItem('mma-writer-view-mode','split');
  }
  if(localStorage.getItem('matlock-writer:new'))return;
  localStorage.setItem('matlock-writer:new',JSON.stringify({title:'Crepe integration QA',filename:'2026-12-07-crepe-qa.md',body,htmlBlocks:[],currentPath:'',currentSha:'',currentPublished:false,savedAt:Date.now()}));
 },{body,defaults:testInfo.title.startsWith('default visual')});
});
async function openVisual(page){
 await page.goto(fixture.origin+'/write/?new=1');
 await expect(page.locator('[data-editor-view]')).toBeVisible();
 const before=await page.locator('#writer-body').inputValue();
 await page.locator('[data-writer-crepe-toggle]').click();
 await expect(page.locator('[data-writer-crepe-root] .ProseMirror')).toBeVisible({timeout:30000});
 await expect(page.locator('#writer-body')).toBeHidden();
 expect(await page.locator('#writer-body').inputValue()).toBe(before);
 await expect(page.locator('[data-writer-crepe-graphic]')).toHaveCount(3);
 return before;
}
test('actual Writer visual mode updates canonical prose immediately and recovers the draft',async({page})=>{
 const before=await openVisual(page);
 const p=page.locator('[data-writer-crepe-root] .ProseMirror p').first();
 await p.click();await page.keyboard.press('End');await page.keyboard.insertText(' Immediate edit.');
 const after=before.replace('Opening paragraph.','Opening paragraph. Immediate edit.');
 expect(await page.locator('#writer-body').inputValue()).toBe(after);
 await page.keyboard.press('Control+z');
 expect(await page.locator('#writer-body').inputValue()).toBe(before);
 await page.keyboard.press('Control+Shift+z');
 expect(await page.locator('#writer-body').inputValue()).toBe(after);
 await page.locator('[data-writer-crepe-toggle]').click();
 await expect(page.locator('#writer-body')).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('matlock-writer:new')).body)).toBe(after);
 await page.reload();
 await expect(page.locator('#writer-body')).toHaveValue(after);
});
test('existing Tale dialog updates visual state and undo restores the canonical graphic',async({page})=>{
 const before=await openVisual(page);
 const card=page.locator('[data-writer-crepe-graphic]').filter({has:page.locator('section[data-writer-block="tale"]')});
 const code=()=>card.locator('section[data-writer-block="tale"]').getAttribute('data-writer-config');
 const original=await code();
 await card.locator('.writer-crepe-graphic-edit').click();
 const dialog=page.locator('[data-tale-dialog]');
 await expect(dialog).toBeVisible();
 await dialog.locator('[data-tale-row-list] .writer-comparison-row:first-child [data-structured-a]').fill('CREPE HOST QA');
 await dialog.locator('[data-tale-insert]').click();
 await expect(dialog).toBeHidden();
 expect(decodeURIComponent(await code())).toContain('CREPE HOST QA');
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('matlock-writer:new')).htmlBlocks.some(b=>b.code.includes('CREPE%20HOST%20QA')))).toBe(true);
 await page.locator('[data-writer-crepe-root] .ProseMirror').focus();await page.keyboard.press('Control+z');
 expect(await code()).toBe(original);
 expect(await page.locator('#writer-body').inputValue()).toBe(before);
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('matlock-writer:new')).htmlBlocks.some(b=>b.code.includes('CREPE%20HOST%20QA')))).toBe(false);
});
test('failed asset load retains exact source',async({page})=>{
 await page.route('**/assets/writer-crepe/editor.js',route=>route.abort());
 await page.goto(fixture.origin+'/write/?new=1');
 await expect(page.locator('[data-editor-view]')).toBeVisible();
 const before=await page.locator('#writer-body').inputValue();
 await page.locator('[data-writer-crepe-toggle]').click();
 await expect(page.locator('[data-writer-crepe-toggle]')).toBeEnabled();
 await expect(page.locator('#writer-body')).toBeVisible();
 await expect(page.locator('#writer-body')).toHaveValue(before);
});
test('immediate visual edit uses existing Writer save',async({page})=>{
 let payload;
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type,accept,x-github-api-version','access-control-allow-methods':'GET,PUT,OPTIONS'};
 await page.route('https://mmamatlock-writer-auth.fighttalkmma.workers.dev/**',route=>route.fulfill({status:401,headers,body:'{}'}));
 await page.route('https://api.github.com/**',route=>{
  const req=route.request(),url=new URL(req.url());
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(req.method()==='PUT'){payload=req.postDataJSON();return route.fulfill({status:200,headers,body:JSON.stringify({content:{sha:'crepe-qa-sha'}})})}
  if(url.pathname.endsWith('/Matlock'))return route.fulfill({status:200,headers,body:'{"owner":{"login":"MatlockFT"},"name":"Matlock"}'});
  if(url.pathname.endsWith('/_posts'))return route.fulfill({status:200,headers,body:'[]'});
  return route.fulfill({status:404,headers,body:'{"message":"Not Found"}'});
 });
 await page.goto(fixture.origin+'/write/?new=1');
 await page.click('[data-github-connect]');
 await page.locator('.writer-token-fallback').evaluate(el=>el.open=true);
 await page.fill('[data-github-token]','github_pat_qa_fake');
 await page.click('[data-github-authorize]');
 await expect(page.locator('[data-github-status]')).toContainText('Connected to MatlockFT/Matlock');
 await page.locator('[data-writer-crepe-toggle]').click();
 const root=page.locator('[data-writer-crepe-root] .ProseMirror');
 await expect(root).toBeVisible({timeout:30000});
 await root.locator('p').first().click();await page.keyboard.press('End');await page.keyboard.insertText(' Saved immediately.');
 await page.click('[data-save-draft]');
 await expect.poll(()=>Boolean(payload)).toBe(true);
 const saved=Buffer.from(payload.content,'base64').toString();
 expect(saved).toContain('Opening paragraph. Saved immediately.');
 expect(saved.match(/data-writer-block=/g)).toHaveLength(3);
 expect(saved).not.toContain('matlock-writer-graphic');
 expect(saved).not.toContain('[HTML VISUAL ·');
});


test('full UFC 335 article retains all 39 graphic identities and mobile layout',async({page})=>{
 test.setTimeout(90000);
 expect(sections).toHaveLength(39);
 await page.goto(fixture.origin+'/write/?new=1');
 await expect(page.locator('[data-editor-view]')).toBeVisible();
 const source=page.locator('#writer-body');
 const before=await source.inputValue();
 expect(before.match(/^\[HTML VISUAL · .*? · #[A-Za-z0-9_-]+\]$/gm)).toHaveLength(39);
 const preview=page.locator('[data-preview-content] section[data-writer-html-block-id]');
 await expect(preview).toHaveCount(39);
 const original=await preview.evaluateAll(nodes=>nodes.map(n=>[n.dataset.writerHtmlBlockId,n.dataset.writerBlock,n.dataset.writerConfig]));
 const start=Date.now();
 await page.locator('[data-writer-crepe-toggle]').click();
 const visual=page.locator('[data-writer-crepe-root]');
 await expect(visual.locator('.ProseMirror')).toBeVisible({timeout:30000});
 await expect(source).toBeHidden();
 const graphics=visual.locator('[data-writer-crepe-graphic]');
 await expect(graphics).toHaveCount(39);
 expect(await source.inputValue()).toBe(before);
 expect(await graphics.evaluateAll(nodes=>nodes.map(n=>{
  const card=n.querySelector('section[data-writer-block]');
  return [n.dataset.writerCrepeGraphic.match(/#([A-Za-z0-9_-]+)\]$/)[1],card.dataset.writerBlock,card.dataset.writerConfig];
 }))).toEqual(original);
 console.log('CREPE_FULL_CARD_MOUNT_MS',Date.now()-start);
 const first=visual.locator('.ProseMirror > p').first();
 await first.click();await page.keyboard.press('End');await page.keyboard.insertText(' QA edit.');
 expect(await source.inputValue()).not.toBe(before);
 await page.keyboard.press('Control+z');
 expect(await source.inputValue()).toBe(before);
 await page.setViewportSize({width:390,height:844});
 await expect(visual).toBeVisible();
 await expect(graphics).toHaveCount(39);
 const geometry=await visual.evaluate(el=>({left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right,width:innerWidth}));
 expect(geometry.left).toBeGreaterThanOrEqual(-1);
 expect(geometry.right).toBeLessThanOrEqual(geometry.width+1);
 expect(await source.inputValue()).toBe(before);
 await page.locator('[data-writer-crepe-toggle]').click();
 await expect(source).toBeVisible();
 expect(await source.inputValue()).toBe(before);
});


test('ordinary Writer does not load the optional editor assets',async({page})=>{
 const loaded=[];
 page.on('request',r=>{if(r.url().includes('/assets/writer-crepe/'))loaded.push(r.url())});
 await page.goto(fixture.origin+'/write/?new=1');
 await expect(page.locator('#writer-body')).toBeVisible();
 await expect(page.locator('[data-writer-crepe-toggle]')).toBeVisible();
 await expect(page.locator('[data-writer-crepe-toggle]')).toHaveAttribute('aria-pressed','false');
 await page.locator('#writer-body').fill('Normal Writer remains available.');
 expect(loaded).toEqual([]);
});
test('missing editor stylesheet keeps the exact Markdown accessible',async({page})=>{
 await page.route('**/assets/writer-crepe/editor.css',route=>route.abort());
 await page.goto(fixture.origin+'/write/?new=1');
 await expect(page.locator('[data-editor-view]')).toBeVisible();
 const before=await page.locator('#writer-body').inputValue();
 await page.locator('[data-writer-crepe-toggle]').click();
 await expect(page.locator('[data-writer-crepe-toggle]')).toBeEnabled();
 await expect(page.locator('#writer-body')).toBeVisible();
 await expect(page.locator('#writer-body')).toHaveValue(before);
});


test('unauthenticated file paste and drop use no temporary URLs and retain the existing source',async({page})=>{
 const before=await openVisual(page);
 const root=page.locator('[data-writer-crepe-root] .ProseMirror');
 const blocked=await root.evaluate(el=>{
  const files=new DataTransfer();
  files.items.add(new File([new Uint8Array([137,80,78,71])],'qa.png',{type:'image/png'}));
  const pasted=new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:files});
  const dropped=new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:files});
  return [!el.dispatchEvent(pasted),!el.dispatchEvent(dropped)];
 });
 expect(blocked).toEqual([true,true]);
 await expect(page.locator('[data-toast]')).toContainText('Connect GitHub before uploading');
 await expect(page.locator('#writer-body')).toHaveValue(before);
 await expect(root.locator('img[src^="blob:"]')).toHaveCount(0);
});
test('visual edits stay in the editor when local storage is unavailable',async({page})=>{
 const before=await openVisual(page);
 const p=page.locator('[data-writer-crepe-root] .ProseMirror p').first();
 await p.click();await page.keyboard.press('End');await page.keyboard.insertText(' Only unsaved copy.');
 const after=before.replace('Opening paragraph.','Opening paragraph. Only unsaved copy.');
 await expect(page.locator('#writer-body')).toHaveValue(after);
 await page.evaluate(()=>{
  const original=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key,value){
   if(key==='matlock-writer:new')throw new DOMException('QA quota','QuotaExceededError');
   return original.call(this,key,value);
  };
 });
 await page.locator('[data-show-library]').click();
 await expect(page.locator('[data-editor-view]')).toBeVisible();
 await expect(page.locator('[data-writer-crepe-root] .ProseMirror')).toBeVisible();
 await expect(page.locator('[data-local-status]')).toContainText('Local autosave unavailable');
 await page.locator('[data-writer-crepe-toggle]').click();
 await expect(page.locator('#writer-body')).toBeVisible();
 await expect(page.locator('#writer-body')).toHaveValue(after);
});


test('visual editor is discoverable after ordinary library navigation and reload',async({page})=>{
 const loaded=[];
 page.on('request',r=>{if(r.url().includes('/assets/writer-crepe/'))loaded.push(r.url())});
 // The library normally fetches the article list; a blocked network request
 // replaces the local-draft card with an error message. Serve the same
 // successful empty listing used for an isolated, signed-out Writer test.
 await page.route('https://api.github.com/**',route=>{
  const url=new URL(route.request().url());
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type,accept,x-github-api-version','access-control-allow-methods':'GET,OPTIONS'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(url.pathname.endsWith('/contents/_posts'))return route.fulfill({status:200,headers,body:'[]'});
  return route.fulfill({status:404,headers,body:'{"message":"Not Found"}'});
 });
 await page.goto(fixture.origin+'/write/');
 await expect(page.locator('[data-library-view]')).toBeVisible();
 await expect(page.locator('[data-writer-crepe-toggle]')).toBeHidden();
 await expect(page.locator('[data-library-resume-local]')).toBeVisible();
 await page.locator('[data-library-resume-local]').click();
 await expect(page.locator('#writer-body')).toBeVisible();
 await expect(page.locator('[data-writer-crepe-toggle]')).toBeVisible();
 expect(new URL(page.url()).searchParams.has('crepe')).toBe(false);
 expect(loaded).toEqual([]);
 await page.reload();
 await expect(page.locator('#writer-body')).toBeVisible();
 await expect(page.locator('[data-writer-crepe-toggle]')).toBeVisible();
 expect(loaded).toEqual([]);
 const before=await page.locator('#writer-body').inputValue();
 await page.locator('[data-writer-crepe-toggle]').click();
 await expect(page.locator('[data-writer-crepe-root] .ProseMirror')).toBeVisible({timeout:30000});
 expect(await page.locator('#writer-body').inputValue()).toBe(before);
 await page.locator('[data-writer-crepe-toggle]').click();
 await expect(page.locator('#writer-body')).toBeVisible();
 await expect(page.locator('#writer-body')).toHaveValue(before);
});


test('visual mode inserts all three canonical graphic types without changing existing source',async({page})=>{
 test.setTimeout(90000);
 let before=await openVisual(page);
 const source=page.locator('#writer-body'),root=page.locator('[data-writer-crepe-root] .ProseMirror');
 const graphic=root.locator('[data-writer-crepe-graphic]');
 const ids=()=>graphic.evaluateAll(nodes=>nodes.map(n=>({token:n.dataset.writerCrepeGraphic,config:n.querySelector('section[data-writer-block]').dataset.writerConfig})));
 const original=await ids();
 const cases=[
  {tool:'tale',type:'tale',fill:async d=>{await d.locator('[data-tale-a]').fill('QA Fighter A');await d.locator('[data-tale-b]').fill('QA Fighter B')}},
  {tool:'stats',type:'stats',fill:async d=>{await d.locator('[data-stats-fighter="a"]').fill('QA Fighter A');await d.locator('[data-stats-fighter="b"]').fill('QA Fighter B')}},
  {tool:'prediction',type:'pick',fill:async d=>{await d.locator('[data-pick-fighter]').fill('QA Fighter A');await d.locator('[data-pick-note]').fill('Visual insertion QA')}}
 ];
 for(const item of cases){
  await root.locator(':scope > p').first().click();
  await page.keyboard.press('End');
  const count=await graphic.count();
  await page.locator('[data-tool="'+item.tool+'"]').click();
  const dialog=page.locator('[data-'+item.type+'-dialog]');
  await expect(dialog).toBeVisible();
  await item.fill(dialog);
  await dialog.locator('[data-'+item.type+'-insert]').click();
  await expect(dialog).toBeHidden();
  await expect(graphic).toHaveCount(count+1);
  const token=await graphic.first().getAttribute('data-writer-crepe-graphic');
  expect(token).toMatch(/^\[HTML VISUAL · .*? · #[A-Za-z0-9_-]+\]$/);
  await expect(graphic.first().locator('section')).toHaveAttribute('data-writer-block',item.type);
  const after=before.replace('Opening paragraph.','Opening paragraph.\n\n'+token);
  expect(await source.inputValue()).toBe(after);
  expect((await ids()).slice(-3)).toEqual(original);
  await root.focus();
  await page.keyboard.press('Control+z');
  await expect(graphic).toHaveCount(count);
  expect(await source.inputValue()).toBe(before);
  await page.keyboard.press('Control+Shift+z');
  await expect(graphic).toHaveCount(count+1);
  expect(await source.inputValue()).toBe(after);
  before=after;
 }
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('matlock-writer:new')).body)).toBe(before);
 const final=await ids();
 await page.locator('[data-writer-crepe-toggle]').click();
 await expect(source).toBeVisible();
 await expect(source).toHaveValue(before);
 await page.reload();
 await expect(source).toHaveValue(before);
 await page.locator('[data-writer-crepe-toggle]').click();
 await expect(graphic).toHaveCount(6);
 expect(await ids()).toEqual(final);
});

test('visual graphic insertion cancellation leaves article and undo history unchanged',async({page})=>{
 const before=await openVisual(page);
 const root=page.locator('[data-writer-crepe-root] .ProseMirror');
 await root.locator(':scope > p').first().click();
 await page.keyboard.press('End');
 await page.keyboard.insertText(' Prior edit.');
 const changed=before.replace('Opening paragraph.','Opening paragraph. Prior edit.');
 await expect(page.locator('#writer-body')).toHaveValue(changed);
 await page.locator('[data-tool="prediction"]').click();
 const dialog=page.locator('[data-pick-dialog]');
 await dialog.locator('[data-pick-fighter]').fill('Cancelled QA');
 await page.keyboard.press('Escape');
 await expect(dialog).toBeHidden();
 await expect(page.locator('#writer-body')).toHaveValue(changed);
 await expect(root.locator('[data-writer-crepe-graphic]')).toHaveCount(3);
 await root.focus();
 await page.keyboard.press('Control+z');
 await expect(page.locator('#writer-body')).toHaveValue(before);
});


test('article details span the entire workspace in every view and keep all fields usable',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto(fixture.origin+'/write/?new=1');
 await expect(page.locator('[data-editor-view]')).toBeVisible();
 const details=page.locator('.writer-article-details'),workspace=page.locator('[data-workspace]');
 if(!(await details.evaluate(el=>el.open))) await details.locator(':scope > summary').click();
 await expect(details.locator('[data-field="title"]')).toBeVisible();
 await expect(details.locator('[data-field="category"]')).toBeVisible();
 const compare=async()=>{
  const d=await details.boundingBox(),w=await workspace.boundingBox();
  expect(Math.abs(d.x-w.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(d.width-w.width)).toBeLessThanOrEqual(2);
  expect(w.y).toBeGreaterThanOrEqual(d.y+d.height-1);
  expect(w.height).toBeGreaterThan(200);
 };
 for(const view of ['split','write','preview']){
  await page.locator('[data-view="'+view+'"]').click();
  await compare();
 }
 await page.locator('[data-field="title"]').fill('Full width article details QA');
 await page.locator('[data-field="description"]').fill('Readable description.');
 await page.locator('[data-field="category"]').fill('News');
 await page.locator('[data-field="tags"]').fill('Writer QA, MMA');
 await expect(page.locator('#writer-preview-title')).toHaveText('Full width article details QA');
 const advanced=details.locator('.writer-meta-advanced');
 if(!(await advanced.evaluate(el=>el.open))) await advanced.locator(':scope > summary').click();
 await expect(details.locator('[data-field="imagePath"]')).toBeVisible();
 await expect(details.locator('[data-field="filename"]')).toBeVisible();
 await details.locator('[data-field="imageAlt"]').fill('Featured image description');
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('matlock-writer:new')).imageAlt)).toBe('Featured image description');
 await compare();
 await page.locator('[data-view="split"]').click();
 await page.setViewportSize({width:390,height:844});
 await expect(details).toBeVisible();
 const geometry=await details.evaluate(el=>({right:el.getBoundingClientRect().right,left:el.getBoundingClientRect().left,width:innerWidth}));
 expect(geometry.left).toBeGreaterThanOrEqual(-1);
 expect(geometry.right).toBeLessThanOrEqual(geometry.width+1);
 await details.locator(':scope > summary').click();
 await expect(page.locator('#writer-body')).toBeVisible();
 await expect(page.locator('[data-field="title"]')).toHaveValue('Full width article details QA');
});

test('visual editor theme defaults dark and toggles independently of article preview without source changes',async({page})=>{
 const before=await openVisual(page);
 const root=page.locator('[data-writer-crepe-root]');
 const theme=page.locator('[data-writer-crepe-theme-toggle]');
 const preview=page.locator('[data-preview-frame]');
 const initialPreview=await preview.getAttribute('data-preview-theme');
 const configs=await root.locator('section[data-writer-block]').evaluateAll(nodes=>nodes.map(n=>n.dataset.writerConfig));
 await expect(root).toHaveAttribute('data-crepe-theme','dark');
 await expect(theme).toHaveText('Editor: Dark');
 await expect(root).toHaveCSS('background-color','rgb(16, 16, 16)');
 expect(await root.locator('.milkdown').evaluate(el=>getComputedStyle(el).getPropertyValue('--crepe-color-background').trim())).toBe('#101010');
 await theme.click();
 await expect(root).toHaveAttribute('data-crepe-theme','light');
 await expect(theme).toHaveText('Editor: Light');
 await expect(root).toHaveCSS('background-color','rgb(255, 255, 255)');
 await expect(preview).toHaveAttribute('data-preview-theme',initialPreview);
 await page.locator('[data-preview-theme-toggle]').click();
 await expect(root).toHaveAttribute('data-crepe-theme','light');
 expect(await preview.getAttribute('data-preview-theme')).not.toBe(initialPreview);
 expect(await page.locator('#writer-body').inputValue()).toBe(before);
 expect(await root.locator('section[data-writer-block]').evaluateAll(nodes=>nodes.map(n=>n.dataset.writerConfig))).toEqual(configs);
 await page.locator('[data-writer-crepe-toggle]').click();
 await expect(theme).toBeHidden();
 await page.reload();
 await page.locator('[data-writer-crepe-toggle]').click();
 await expect(root).toHaveAttribute('data-crepe-theme','light');
 await expect(theme).toHaveText('Editor: Light');
 await expect(page.locator('#writer-body')).toHaveValue(before);
});


test('default visual mode opens the article automatically in Write without loading in the library',async({page})=>{
 const requests=[];
 page.on('request',r=>{if(r.url().includes('/assets/writer-crepe/'))requests.push(r.url())});
 await page.route('https://api.github.com/**',route=>{
  const url=new URL(route.request().url());
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type,accept,x-github-api-version','access-control-allow-methods':'GET,OPTIONS'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  return route.fulfill({status:200,headers,body:url.pathname.endsWith('/contents/_posts')?'[]':'{}'});
 });
 await page.goto(fixture.origin+'/write/');
 await expect(page.locator('[data-library-view]')).toBeVisible();
 await expect(page.locator('[data-library-resume-local]')).toBeVisible();
 expect(requests).toEqual([]);
 await page.locator('[data-library-resume-local]').click();
 const root=page.locator('[data-writer-crepe-root] .ProseMirror'),source=page.locator('#writer-body');
 await expect(root).toBeVisible({timeout:30000});
 await expect(source).toBeHidden();
 await expect(page.locator('[data-workspace]')).toHaveAttribute('data-view-mode','write');
 await expect(page.locator('.writer-preview-pane')).toBeHidden();
 await expect(page.locator('.writer-preview-controls')).toBeHidden();
 await expect(page.locator('[data-writer-crepe-root]')).toHaveAttribute('data-crepe-theme','dark');
 await expect(root.locator('[data-writer-crepe-graphic]')).toHaveCount(3);
 await expect(page.locator('[data-tool="tale"]')).toBeVisible();
 await expect(page.locator('[data-autocorrect-toggle]')).toBeVisible();
 const before=await source.inputValue();
 await page.locator('[data-view="split"]').click();
 await expect(page.locator('.writer-preview-pane')).toBeVisible();
 await expect(page.locator('.writer-preview-controls')).toBeVisible();
 await page.locator('[data-view="write"]').click();
 await expect(root).toBeVisible();
 await page.locator('[data-writer-crepe-toggle]').click();
 await expect(source).toBeVisible();
 await expect(source).toHaveValue(before);
 await expect(page.locator('[data-autocorrect-toggle]')).toBeVisible();
 await page.reload();
 await expect(source).toBeVisible();
 await expect(page.locator('[data-writer-crepe-toggle]')).toBeEnabled();
 expect(await page.evaluate(()=>localStorage.getItem('matlock-writer:editor-mode'))).toBe('markdown');
 await page.locator('[data-writer-crepe-toggle]').click();
 await expect(root).toBeVisible();
 await page.reload();
 await expect(root).toBeVisible({timeout:30000});
 await expect(source).toHaveValue(before);
});

test('default visual mode preserves the source if the automatic asset load fails',async({page})=>{
 await page.route('**/assets/writer-crepe/editor.js',route=>route.abort());
 await page.goto(fixture.origin+'/write/?new=1');
 await expect(page.locator('[data-editor-view]')).toBeVisible();
 const source=page.locator('#writer-body');
 const before=await source.inputValue();
 await expect(page.locator('[data-toast]')).toContainText('Visual editor unavailable');
 await expect(source).toBeVisible();
 await expect(page.locator('[data-writer-crepe-toggle]')).toBeEnabled();
 await expect(source).toHaveValue(before);
 expect(await page.evaluate(()=>localStorage.getItem('matlock-writer:editor-mode'))).toBeNull();
});

test('default visual mode does not overwrite Markdown edits made during a slow load',async({page})=>{
 let release;
 const hold=new Promise(resolve=>release=resolve);
 let requested=false;
 await page.route('**/assets/writer-crepe/editor.js',async route=>{requested=true;await hold;await route.continue();});
 await page.goto(fixture.origin+'/write/?new=1');
 await expect.poll(()=>requested).toBe(true);
 const source=page.locator('#writer-body');
 const before=await source.inputValue();
 const changed=before.replace('Opening paragraph.','Opening paragraph. Slow-load edit.');
 await source.fill(changed);
 release();
 await expect(page.locator('[data-writer-crepe-toggle]')).toBeEnabled({timeout:30000});
 await expect(source).toBeVisible();
 await expect(source).toHaveValue(changed);
 await expect(page.locator('[data-writer-crepe-root]')).toBeHidden();
 await page.locator('[data-writer-crepe-toggle]').click();
 await expect(page.locator('[data-writer-crepe-root] .ProseMirror')).toBeVisible({timeout:30000});
 await expect(source).toHaveValue(changed);
});

test('default visual mode supports an empty new article',async({page})=>{
 await page.addInitScript(()=>localStorage.removeItem('matlock-writer:new'));
 await page.goto(fixture.origin+'/write/?new=1');
 const root=page.locator('[data-writer-crepe-root] .ProseMirror');
 await expect(root).toBeVisible({timeout:30000});
 await expect(page.locator('#writer-body')).toHaveValue('');
 await root.click();
 await page.keyboard.insertText('New visual article.');
 await expect(page.locator('#writer-body')).toHaveValue(/New visual article\./);
});


test('default visual mode keeps split panes inside a short desktop viewport with details open',async({page})=>{
 await page.setViewportSize({width:1920,height:1080});
 await page.goto(fixture.origin+'/write/?new=1');
 const root=page.locator('[data-writer-crepe-root] .ProseMirror');
 await expect(root).toBeVisible({timeout:30000});
 await page.locator('[data-view="split"]').click();
 const details=page.locator('.writer-article-details');
 if(!(await details.evaluate(el=>el.open)))await details.locator(':scope > summary').click();
 const advanced=details.locator('.writer-meta-advanced');
 if(!(await advanced.evaluate(el=>el.open)))await advanced.locator(':scope > summary').click();
 for(const height of [1080,820,720]){
  await page.setViewportSize({width:1920,height});
  await expect.poll(async()=>page.evaluate(()=>{
   const w=document.querySelector('[data-workspace]').getBoundingClientRect();
   const e=document.querySelector('.writer-editor-pane').getBoundingClientRect();
   const p=document.querySelector('.writer-preview-pane').getBoundingClientRect();
   return Math.max(w.bottom,e.bottom,p.bottom)-innerHeight;
  })).toBeLessThanOrEqual(2);
  const geometry=await page.evaluate(()=>{
   const e=document.querySelector('.writer-editor-pane').getBoundingClientRect();
   const p=document.querySelector('.writer-preview-pane').getBoundingClientRect();
   return {editor:e.height,preview:p.height};
  });
  expect(Math.abs(geometry.editor-geometry.preview)).toBeLessThanOrEqual(3);
  expect(geometry.editor).toBeGreaterThan(120);
 }
});


test('default visual media restores existing images, videos and embeds without rewriting source',async({page})=>{
 await page.goto(fixture.origin+'/write/?new=1');
 const root=page.locator('[data-writer-crepe-root] .ProseMirror'),source=page.locator('#writer-body');
 await expect(root).toBeVisible({timeout:30000});
 const before=await source.inputValue();
 for(const markup of mediaSamples)expect(before).toContain(markup);
 const media=root.locator('[data-writer-crepe-media]');
 await expect(media).toHaveCount(4);
 await expect(media.nth(0).locator('img')).toHaveAttribute('alt','Original & exact');
 await expect(media.nth(0)).toContainText('Original image credit.');
 await expect(media.nth(1).locator('video')).toHaveAttribute('src','https://example.com/original.mp4');
 await expect(media.nth(2).locator('a')).toHaveAttribute('href','https://www.youtube.com/embed/dQw4w9WgXcQ');
 await expect(media.nth(3).locator('a')).toHaveAttribute('href','https://x.com/MMAMatlock/status/2100109052697051428');
 await expect(root.locator('iframe')).toHaveCount(0);
 await root.locator(':scope > p').first().click();
 await page.keyboard.press('End');await page.keyboard.insertText(' Media-safe edit.');
 await expect(source).toHaveValue(before.replace('Opening paragraph.','Opening paragraph. Media-safe edit.'));
 await page.keyboard.press('Control+z');await expect(source).toHaveValue(before);
 await page.reload();
 await expect(root).toBeVisible({timeout:30000});
 await expect(source).toHaveValue(before);
 await expect(media).toHaveCount(4);
});

test('default visual media inserts image, video, YouTube and X with exact undo and redo',async({page})=>{
 await page.goto(fixture.origin+'/write/?new=1');
 const root=page.locator('[data-writer-crepe-root] .ProseMirror'),source=page.locator('#writer-body');
 await expect(root).toBeVisible({timeout:30000});
 let before=await source.inputValue();
 const configs=await root.locator('section[data-writer-block]').evaluateAll(nodes=>nodes.map(n=>n.dataset.writerConfig));
 const cases=[
  {type:'image',field:'[data-inline-image-url]',url:'/assets/uploads/qa-new.png',extra:'[data-inline-image-caption]',value:'QA photo credit'},
  {type:'video',field:'[data-inline-video-url]',url:'https://example.com/qa-new.mp4',extra:'[data-inline-video-caption]',value:'QA video credit'},
  {type:'youtube',field:'[data-youtube-url]',url:'https://www.youtube.com/watch?v=dQw4w9WgXcQ',extra:'[data-youtube-title]',value:'QA YouTube'},
  {type:'x',field:'[data-x-url]',url:'https://x.com/MMAMatlock/status/2100109052697051428'}
 ];
 for(let index=0;index<cases.length;index++){
  const item=cases[index];
  await root.locator(':scope > p').first().click();await page.keyboard.press('End');
  await page.locator('[data-tool="'+item.type+'"]').click();
  const dialog=page.locator('[data-'+item.type+'-dialog]');
  await expect(dialog).toBeVisible();
  await dialog.locator(item.field).fill(item.url);
  if(item.extra)await dialog.locator(item.extra).fill(item.value);
  await dialog.locator('[data-'+item.type+'-insert]').click();
  await expect(dialog).toBeHidden();
  const media=root.locator('[data-writer-crepe-media]');
  await expect(media).toHaveCount(index+1);
  await expect(media.first()).toHaveAttribute('data-writer-crepe-media',item.type);
  const raw=await media.first().getAttribute('data-writer-crepe-media-value');
  const markup=item.type==='x'?'[EMBED X]('+raw+')':raw;
  const after=before.replace('Opening paragraph.','Opening paragraph.\n\n'+markup);
  await expect(source).toHaveValue(after);
  await root.focus();await page.keyboard.press('Control+z');
  await expect(source).toHaveValue(before);
  await expect(media).toHaveCount(index);
  await page.keyboard.press('Control+Shift+z');
  await expect(source).toHaveValue(after);
  await expect(media).toHaveCount(index+1);
  before=after;
 }
 expect(await root.locator('section[data-writer-block]').evaluateAll(nodes=>nodes.map(n=>n.dataset.writerConfig))).toEqual(configs);
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('matlock-writer:new')).body)).toBe(before);
 await page.reload();
 await expect(root).toBeVisible({timeout:30000});
 await expect(source).toHaveValue(before);
 await expect(root.locator('[data-writer-crepe-media]')).toHaveCount(4);
 await page.locator('[data-writer-crepe-toggle]').click();
 await expect(source).toBeVisible();await expect(source).toHaveValue(before);
});

// Exercise the existing Cloudflare GitHub bridge and delegated Netlify
// upload endpoints without creating a real remote image, video or article.
async function mockVisualMediaServices(page,{holdImage=false}={}){
 const auth='https://mmamatlock-writer-auth.fighttalkmma.workers.dev';
 const media='https://mmamatlock-writer-auth.netlify.app';
 const writerId='mws_visual_media_qa_session',mediaId='mwm_'+'M'.repeat(48);
 const state={images:[],parts:[],finalized:null,saved:null,release:null};
 const imageHold=holdImage?new Promise(resolve=>state.release=resolve):null;
 const headers={'access-control-allow-origin':fixture.origin,'access-control-allow-headers':'accept,content-type,x-writer-session,x-upload-id,x-chunk-index,x-chunk-count,x-file-size,x-file-type,x-asset-name','access-control-allow-methods':'GET,POST,PUT,OPTIONS'};
 await page.addInitScript(id=>localStorage.setItem('matlock-writer:server-session',id),writerId);
 await page.route(auth+'/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  const respond=(status,body)=>route.fulfill({status,headers,body:JSON.stringify(body)});
  if(req.method()==='OPTIONS')return respond(204,null);
  if(url.pathname==='/auth/github/health')return respond(200,{ok:true,configured:true});
  if(url.pathname==='/api/writer/session')return respond(200,{ok:true,login:'MatlockFT'});
  if(url.pathname==='/api/writer/media-session')return respond(200,{ok:true,mediaBase:media,sessionId:mediaId,expiresAt:Date.now()+3600000});
  if(url.pathname==='/api/writer/github'){
   const p=url.searchParams.get('path')||'';
   if(req.method()==='PUT'){
    if(p.includes('/assets/uploads/')){
     state.images.push(p);
     if(imageHold)await imageHold;
    }else if(p.includes('/_posts/'))state.saved=req.postDataJSON();
    return respond(200,{content:{sha:'visual-media-qa-sha'}});
   }
   if(p==='')return respond(200,{owner:{login:'MatlockFT'},name:'Matlock'});
   if(p.includes('/contents/_posts/')||p.includes('/contents/assets/')||p.includes('/commits'))return respond(404,{message:'Not Found'});
   return respond(200,[]);
  }
  return respond(404,{message:'Unexpected QA route'});
 });
 await page.route(media+'/**',route=>{
  const req=route.request(),url=new URL(req.url());
  const respond=(status,body)=>route.fulfill({status,headers,body:JSON.stringify(body)});
  if(req.method()==='OPTIONS')return respond(204,null);
  if(url.pathname==='/api/writer/media-chunk'){
   if(req.method()==='GET')return respond(200,{found:false,chunkSize:0});
   const bytes=req.postDataBuffer();state.parts.push(bytes);
   return respond(200,{ok:true,chunkIndex:Number(req.headers()['x-chunk-index']),chunkSize:bytes.length});
  }
  if(url.pathname==='/api/writer/media-finalize'){state.finalized=req.postDataJSON();return respond(202,{state:'queued'});}
  if(url.pathname==='/api/writer/media-status')return respond(200,{state:'complete',url:'https://github.com/MatlockFT/Matlock/releases/download/writer-media-qa/clip.mp4'});
  return respond(404,{message:'Unexpected QA media route'});
 });
 return state;
}

test('default visual media uses the existing image and video upload pipelines and saves raw media',async({page})=>{
 test.setTimeout(90000);
 const state=await mockVisualMediaServices(page);
 await page.goto(fixture.origin+'/write/?new=1');
 await expect(page.locator('[data-github-status]')).toContainText('Connected to');
 const root=page.locator('[data-writer-crepe-root] .ProseMirror'),source=page.locator('#writer-body');
 await expect(root).toBeVisible({timeout:30000});
 await root.locator(':scope > p').first().click();
 await page.locator('[data-tool="image"]').click();
 await page.locator('[data-inline-image-file]').setInputFiles({name:'qa-upload.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==','base64')});
 await page.locator('[data-inline-image-caption]').fill('Uploaded image credit.');
 await page.locator('[data-image-insert]').click();
 await expect(page.locator('[data-image-dialog]')).toBeHidden();
 await expect(root.locator('[data-writer-crepe-media="image"]')).toHaveCount(1);
 expect(state.images).toHaveLength(1);
 await root.locator(':scope > p').first().click();
 await page.locator('[data-tool="video"]').click();
 await page.locator('[data-inline-video-file]').setInputFiles({name:'qa-upload.mp4',mimeType:'video/mp4',buffer:Buffer.from('visual video QA bytes')});
 await page.locator('[data-inline-video-caption]').fill('Uploaded video credit.');
 await page.locator('[data-video-insert]').click();
 await expect(page.locator('[data-video-dialog]')).toBeHidden({timeout:45000});
 await expect(root.locator('[data-writer-crepe-media="video"]')).toHaveCount(1);
 expect(state.parts).toHaveLength(1);expect(state.parts[0].toString()).toBe('visual video QA bytes');
 expect(state.finalized).not.toBeNull();
 const body=await source.inputValue();
 expect(body).toContain('qa-upload.png');expect(body).toContain('writer-media-qa/clip.mp4');
 expect(body).not.toContain('WRITER_VIDEO_UPLOAD');
 await page.locator('[data-save-draft]').click();
 await expect.poll(()=>Boolean(state.saved)).toBe(true);
 const saved=Buffer.from(state.saved.content,'base64').toString();
 expect(saved).toContain('Uploaded image credit.');expect(saved).toContain('Uploaded video credit.');
 expect(saved).toContain('qa-upload.png');expect(saved).toContain('writer-media-qa/clip.mp4');
 expect(saved).not.toContain('matlockWriterMedia');expect(saved).not.toContain('WRITER_VIDEO_UPLOAD');
 await expect(root).toBeVisible();
 await expect(source).toHaveValue(body);
});

test('default visual media does not place an image after its upload dialog is canceled',async({page})=>{
 const state=await mockVisualMediaServices(page,{holdImage:true});
 await page.goto(fixture.origin+'/write/?new=1');
 await expect(page.locator('[data-github-status]')).toContainText('Connected to');
 const root=page.locator('[data-writer-crepe-root] .ProseMirror'),source=page.locator('#writer-body');
 await expect(root).toBeVisible({timeout:30000});
 const before=await source.inputValue();
 await root.locator(':scope > p').first().click();await page.locator('[data-tool="image"]').click();
 await page.locator('[data-inline-image-file]').setInputFiles({name:'qa-canceled.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==','base64')});
 await page.locator('[data-image-insert]').click();
 try {
  await expect.poll(()=>state.images.length).toBe(1);
  await page.keyboard.press('Escape');await expect(page.locator('[data-image-dialog]')).toBeHidden();
 } finally {state.release();}
 await expect(page.locator('.writer-toast')).toContainText('Image uploaded but not placed');
 await expect(source).toHaveValue(before);
 await expect(root.locator('[data-writer-crepe-media]')).toHaveCount(0);
});


test('Markdown outline headings stay clickable below the toolbar with full-width details open',async({page})=>{
 await page.setViewportSize({width:1920,height:820});
 await page.goto(fixture.origin+'/write/?new=1');
 const source=page.locator('#writer-body');
 await expect(source).toBeVisible();
 const details=page.locator('.writer-article-details');
 if(!(await details.evaluate(el=>el.open)))await details.locator(':scope > summary').click();
 const body='## Main section\nLead\n\n### Child section\nChild copy\n\n## Final section\nEnd';
 await source.fill(body);
 const more=page.locator('[data-writer-mode-more]');
 if(!(await more.evaluate(el=>el.open)))await more.locator(':scope > summary').click();
 await page.locator('[data-wordtool="outline"]').click();
 const outline=page.locator('[data-wordtools-outline]');
 await expect(outline).toBeVisible();
 const child=outline.locator('.writer-wordtools-outline-item').filter({hasText:'Child section'});
 await expect(child).toBeVisible();
 await child.click();
 await expect(child).toHaveAttribute('aria-current','location');
 expect(await source.evaluate(el=>el.selectionStart)).toBe(body.indexOf('### Child section'));
 expect(await page.locator('.writer-editor-pane').evaluate(el=>el.scrollTop)).toBe(0);
 const box=await child.boundingBox(),toolbar=await page.locator('.writer-toolbar').boundingBox();
 expect(box.y).toBeGreaterThanOrEqual(toolbar.y+toolbar.height-1);
});


test('default visual media restores and moves rich blocks one position with exact source and undo',async({page})=>{
 test.setTimeout(60000);
 await page.goto(fixture.origin+'/write/?new=1');
 const root=page.locator('[data-writer-crepe-root] .ProseMirror'),source=page.locator('#writer-body');
 await expect(root).toBeVisible({timeout:30000});
 const initial=await source.inputValue();
 const graphic=root.locator('[data-writer-crepe-graphic]'),media=root.locator('[data-writer-crepe-media]');
 await expect(graphic).toHaveCount(3);
 await expect(media).toHaveCount(4);
 const token=await graphic.first().getAttribute('data-writer-crepe-graphic');
 const cfg=await graphic.first().locator('section[data-writer-block]').getAttribute('data-writer-config');
 const secondToken=await graphic.nth(1).getAttribute('data-writer-crepe-graphic');
 const thirdToken=await graphic.nth(2).getAttribute('data-writer-crepe-graphic');
 const reordered=initial.replace('Opening paragraph.\n\n'+token,token+'\n\nOpening paragraph.');
 expect(reordered).not.toBe(initial);
 const moveErrors=[];
 page.on('console',msg=>{if(msg.type()==='error'&&msg.text().includes('Writer block move:'))moveErrors.push(msg.text());});
 await graphic.first().locator('[data-writer-crepe-move="up"]').click();
 try {
  await expect(source).toHaveValue(reordered);
 } catch(error) {
  console.log('MOVE_DIAGNOSTIC '+JSON.stringify({
   toast:await page.locator('.writer-toast').textContent(),
   errors:moveErrors,
   blockOrder:await root.locator(':scope > *').evaluateAll(nodes=>nodes.map(n=>({tag:n.tagName,graphic:n.dataset.writerCrepeGraphic||null,media:n.dataset.writerCrepeMedia||null})))
  }));
  throw error;
 }
 await expect(root.locator(':scope > [data-writer-crepe-graphic]').first()).toHaveAttribute('data-writer-crepe-graphic',token);
 await expect(graphic.first().locator('section[data-writer-block]')).toHaveAttribute('data-writer-config',cfg);
 // Crepe can insert a block-handle decoration before the first real node.
 expect(await root.locator(':scope > *').evaluateAll(nodes=>{
  const graphicIndex=nodes.findIndex(n=>n.hasAttribute('data-writer-crepe-graphic'));
  const paragraphIndex=nodes.findIndex(n=>n.tagName==='P'&&n.textContent==='Opening paragraph.');
  return graphicIndex>=0&&paragraphIndex>graphicIndex;
 })).toBe(true);
 await graphic.first().locator('[data-writer-crepe-move="up"]').click();
 await expect(source).toHaveValue(reordered);
 await root.focus();await page.keyboard.press('Control+z');
 await expect(source).toHaveValue(initial);
 await page.keyboard.press('Control+Shift+z');await expect(source).toHaveValue(reordered);
 // Move two adjacent graphic cards without changing their configurations.
 const afterGraphics=reordered.replace(secondToken+'\n\n'+thirdToken,thirdToken+'\n\n'+secondToken);
 expect(afterGraphics).not.toBe(reordered);
 await graphic.nth(1).locator('[data-writer-crepe-move="down"]').click();
 await expect(source).toHaveValue(afterGraphics);
 await expect(graphic.nth(1)).toHaveAttribute('data-writer-crepe-graphic',thirdToken);
 // Swap existing media with their exact raw HTML retained.
 const afterMedia=afterGraphics.replace(mediaSamples[0]+'\n\n'+mediaSamples[1],mediaSamples[1]+'\n\n'+mediaSamples[0]);
 expect(afterMedia).not.toBe(afterGraphics);
 await media.first().locator('[data-writer-crepe-move="down"]').click();
 await expect(source).toHaveValue(afterMedia);
 await expect(media.first()).toHaveAttribute('data-writer-crepe-media','video');
 await root.focus();await page.keyboard.press('Control+z');
 await expect(source).toHaveValue(afterGraphics);
 await page.keyboard.press('Control+Shift+z');await expect(source).toHaveValue(afterMedia);
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('matlock-writer:new')).body)).toBe(afterMedia);
 await page.reload();
 await expect(root).toBeVisible({timeout:30000});
 await expect(source).toHaveValue(afterMedia);
 await expect(media.first()).toHaveAttribute('data-writer-crepe-media','video');
 await expect(graphic.nth(1)).toHaveAttribute('data-writer-crepe-graphic',thirdToken);
});

test('default visual media restores and edits image and video properties without changing other blocks',async({page})=>{
 await page.goto(fixture.origin+'/write/?new=1');
 const root=page.locator('[data-writer-crepe-root] .ProseMirror'),source=page.locator('#writer-body');
 await expect(root).toBeVisible({timeout:30000});
 const initial=await source.inputValue();
 const image=root.locator('[data-writer-crepe-media="image"]'),video=root.locator('[data-writer-crepe-media="video"]');
 const dialog=page.locator('[data-crepe-media-edit-dialog]');
 await image.locator('[data-writer-crepe-media-edit]').click();
 await expect(dialog).toBeVisible();
 await expect(dialog.locator('[data-crepe-media-accessible]')).toHaveValue('Original & exact');
 await expect(dialog.locator('[data-crepe-media-width]')).toHaveValue('100');
 // An unchanged edit must not normalize the original source.
 await dialog.locator('[data-crepe-media-save]').click();
 await expect(dialog).toBeHidden();await expect(source).toHaveValue(initial);
 await image.locator('[data-writer-crepe-media-edit]').click();
 await dialog.locator('[data-crepe-media-url]').fill('/assets/uploads/qa-replacement.png');
 await dialog.locator('[data-crepe-media-caption]').fill('Edited photo credit.');
 await dialog.locator('[data-crepe-media-accessible]').fill('New alt text');
 await dialog.locator('[data-crepe-media-flow]').selectOption('wrap');
 await dialog.locator('[data-crepe-media-align]').selectOption('right');
 await dialog.locator('[data-crepe-media-width]').fill('47.5');
 await dialog.locator('[data-crepe-media-save]').click();
 await expect(dialog).toBeHidden();
 const changedImage=await image.getAttribute('data-writer-crepe-media-value');
 expect(changedImage).toContain('data-writer-media-id="qa-image"');
 expect(changedImage).toContain('data-media-width="47.5"');
 expect(changedImage).toContain('data-media-align="right"');
 expect(changedImage).toContain('data-media-flow="wrap"');
 expect(changedImage).toContain('loading="lazy"');
 await expect(image.locator('img')).toHaveAttribute('src','/assets/uploads/qa-replacement.png');
 await expect(image.locator('img')).toHaveAttribute('alt','New alt text');
 await expect(image).toContainText('Edited photo credit.');
 await expect(image.locator('.writer-crepe-media-display')).toHaveAttribute('data-media-align','right');
 expect(await image.locator('.writer-crepe-media-display').evaluate(el=>el.style.width)).toBe('47.5%');
 const afterImage=initial.replace(mediaSamples[0],changedImage);
 await expect(source).toHaveValue(afterImage);
 await root.focus();await page.keyboard.press('Control+z');
 await expect(source).toHaveValue(initial);
 await page.keyboard.press('Control+Shift+z');await expect(source).toHaveValue(afterImage);
 await video.locator('[data-writer-crepe-media-edit]').click();
 await dialog.locator('[data-crepe-media-width]').fill('70');
 await dialog.locator('[data-crepe-media-align]').selectOption('left');
 await dialog.locator('[data-crepe-media-caption]').fill('Updated video credit.');
 await dialog.locator('[data-crepe-media-save]').click();
 await expect(dialog).toBeHidden();
 const changedVideo=await video.getAttribute('data-writer-crepe-media-value');
 expect(changedVideo).toContain('data-writer-media-id="qa-video"');
 expect(changedVideo).toContain('data-media-width="70"');
 expect(changedVideo).toContain('data-media-align="left"');
 expect(changedVideo).toContain('preload="none"');
 const afterVideo=afterImage.replace(mediaSamples[1],changedVideo);
 await expect(source).toHaveValue(afterVideo);
 await root.focus();await page.keyboard.press('Control+z');await expect(source).toHaveValue(afterImage);
 await page.keyboard.press('Control+Shift+z');await expect(source).toHaveValue(afterVideo);
 await video.locator('[data-writer-crepe-media-edit]').click();
 await dialog.locator('[data-crepe-media-width]').fill('33');
 await page.keyboard.press('Escape');await expect(dialog).toBeHidden();
 await expect(source).toHaveValue(afterVideo);
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('matlock-writer:new')).body)).toBe(afterVideo);
 await page.reload();
 await expect(root).toBeVisible({timeout:30000});await expect(source).toHaveValue(afterVideo);
 await expect(video.locator('.writer-crepe-media-display')).toHaveAttribute('data-media-align','left');
 expect(await video.locator('.writer-crepe-media-display').evaluate(el=>el.style.width)).toBe('70%');
});


// Exercise native browser file transfer events, not the media dialogs.
async function dispatchVisualFile(target,kind,filename,mime,content){
 return target.evaluate((el,{kind,filename,mime,content})=>{
  const transfer=new DataTransfer();
  transfer.items.add(new File([Uint8Array.from(atob(content),c=>c.charCodeAt(0))],filename,{type:mime}));
  const rect=el.getBoundingClientRect();
  const event=kind==='paste'
   ?new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:transfer})
   :new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer,
      clientX:rect.left+Math.min(12,rect.width/2),clientY:rect.top+rect.height/2});
  return !el.dispatchEvent(event);
 },{kind,filename,mime,content});
}
const transferPng='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==';

test('default visual file transfers upload pasted images and dropped videos at their actual block anchors',async({page})=>{
 test.setTimeout(90000);
 const state=await mockVisualMediaServices(page);
 await page.goto(fixture.origin+'/write/?new=1');
 await expect(page.locator('[data-github-status]')).toContainText('Connected to');
 const root=page.locator('[data-writer-crepe-root] .ProseMirror'),source=page.locator('#writer-body');
 await expect(root).toBeVisible({timeout:30000});
 const initial=await source.inputValue();
 const opening=root.locator(':scope > p').filter({hasText:'Opening paragraph.'});
 await opening.click();await page.keyboard.press('End');
 expect(await dispatchVisualFile(opening,'paste','clipboard.png','image/png',transferPng)).toBe(true);
 const image=root.locator('[data-writer-crepe-media="image"]');
 await expect(image).toHaveCount(1);
 expect(state.images).toHaveLength(1);expect(state.images[0]).toContain('-pasted-');
 const rawImage=await image.getAttribute('data-writer-crepe-media-value');
 const afterImage=initial.replace('Opening paragraph.','Opening paragraph.\n\n'+rawImage);
 await expect(source).toHaveValue(afterImage);
 const closing=root.locator(':scope > p').filter({hasText:'Closing paragraph.'});
 await closing.scrollIntoViewIfNeeded();
 // The caret remains near the opening paragraph; the drop must use coordinates.
 expect(await dispatchVisualFile(closing,'drop','qa-dropped.mp4','video/mp4',Buffer.from('dropped video QA bytes').toString('base64'))).toBe(true);
 const video=root.locator('[data-writer-crepe-media="video"]');
 await expect(video).toHaveCount(1,{timeout:45000});
 expect(state.parts).toHaveLength(1);expect(state.parts[0].toString()).toBe('dropped video QA bytes');
 const rawVideo=await video.getAttribute('data-writer-crepe-media-value');
 // The shared insertion path preserves the existing final line ending and
 // adds the remaining separator for a raw HTML block at the end of the article.
 expect(afterImage.endsWith('Closing paragraph.\n')).toBe(true);
 const afterVideo=afterImage.replace('Closing paragraph.\n','Closing paragraph.\n\n'+rawVideo+'\n\n');
 await expect(source).toHaveValue(afterVideo);
 expect(afterVideo).not.toMatch(/(?:blob:|WRITER_VIDEO_UPLOAD|WRITER_IMAGE_UPLOAD)/);
 await root.focus();await page.keyboard.press('Control+z');await expect(source).toHaveValue(afterImage);
 await page.keyboard.press('Control+Shift+z');await expect(source).toHaveValue(afterVideo);
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('matlock-writer:new')).body)).toBe(afterVideo);
 await page.reload();await expect(root).toBeVisible({timeout:30000});await expect(source).toHaveValue(afterVideo);
});

test('default visual file transfer keeps later edits and does not place a stale upload',async({page})=>{
 const state=await mockVisualMediaServices(page,{holdImage:true});
 await page.goto(fixture.origin+'/write/?new=1');
 await expect(page.locator('[data-github-status]')).toContainText('Connected to');
 const root=page.locator('[data-writer-crepe-root] .ProseMirror'),source=page.locator('#writer-body');
 await expect(root).toBeVisible({timeout:30000});
 const initial=await source.inputValue();
 const opening=root.locator(':scope > p').first();
 await opening.click();await page.keyboard.press('End');
 expect(await dispatchVisualFile(opening,'paste','qa-stale.png','image/png',transferPng)).toBe(true);
 const after=initial.replace('Opening paragraph.','Opening paragraph. Updated while uploading.');
 try{
  await expect.poll(()=>state.images.length).toBe(1);
  await page.keyboard.insertText(' Updated while uploading.');
  await expect(source).toHaveValue(after);
 }finally{state.release();}
 await expect(page.locator('.writer-toast')).toContainText('Image uploaded but not placed');
 await expect(source).toHaveValue(after);
 await expect(root.locator('[data-writer-crepe-media]')).toHaveCount(0);
 await expect(root).toBeVisible();
});


test('default visual custom HTML inserts, edits, removes and recovers the exact existing block format',async({page})=>{
 await page.goto(fixture.origin+'/write/?new=1');
 const root=page.locator('[data-writer-crepe-root] .ProseMirror'),source=page.locator('#writer-body');
 await expect(root).toBeVisible({timeout:30000});
 const initial=await source.inputValue();
 const dialog=page.locator('[data-html-dialog]'),graphics=root.locator('[data-writer-crepe-graphic]');
 await expect(graphics).toHaveCount(3);
 await root.locator(':scope > p').first().click();await page.keyboard.press('End');
 await page.locator('[data-tool="html"]').click();
 await expect(dialog).toBeVisible();
 await dialog.locator('[data-html-label]').fill('QA custom visual');
 const original='<section class="article-html-visual"><style>body{font-size:40px}</style><p>Custom visual QA.</p></section>';
 await dialog.locator('[data-html-code]').fill(original);
 await dialog.locator('[data-html-insert]').click();await expect(dialog).toBeHidden();
 await expect(graphics).toHaveCount(4);
 const card=graphics.first(),token=await card.getAttribute('data-writer-crepe-graphic');
 const id=token.match(/#([A-Za-z0-9_-]+)\]$/)[1];
 const inserted=initial.replace('Opening paragraph.','Opening paragraph.\n\n'+token);
 await expect(source).toHaveValue(inserted);
 await expect(card.locator('iframe')).toHaveAttribute('sandbox','');
 await expect(card.frameLocator('iframe').locator('p')).toHaveText('Custom visual QA.');
 await expect(root.locator(':scope > p').first()).toHaveText('Opening paragraph.');
 const savedCode=()=>page.evaluate(id=>JSON.parse(localStorage.getItem('matlock-writer:new')).htmlBlocks.find(b=>b.id===id)?.code,id);
 await expect.poll(savedCode).toBe(original);
 await root.focus();await page.keyboard.press('Control+z');await expect(source).toHaveValue(initial);
 await page.keyboard.press('Control+Shift+z');await expect(source).toHaveValue(inserted);
 await card.locator('.writer-crepe-graphic-edit').click();
 await expect(dialog.locator('[data-html-code]')).toHaveValue(original);
 await dialog.locator('[data-html-code]').fill('<script>alert(1)</script>');
 await dialog.locator('[data-html-insert]').click();
 await expect(dialog).toBeVisible();await expect(source).toHaveValue(inserted);
 await expect(page.locator('[data-toast]')).toContainText('Script tags are not supported');
 const modified='<section class="article-html-visual"><p>Edited HTML visual QA.</p></section>';
 await dialog.locator('[data-html-label]').fill('QA renamed visual');
 await dialog.locator('[data-html-code]').fill(modified);
 await dialog.locator('[data-html-insert]').click();await expect(dialog).toBeHidden();
 const editedToken=await card.getAttribute('data-writer-crepe-graphic');
 expect(editedToken).toBe('[HTML VISUAL · QA renamed visual · #'+id+']');
 const edited=inserted.replace(token,editedToken);
 await expect(source).toHaveValue(edited);await expect.poll(savedCode).toBe(modified);
 await root.focus();await page.keyboard.press('Control+z');await expect(source).toHaveValue(inserted);
 await expect.poll(savedCode).toBe(original);
 await page.keyboard.press('Control+Shift+z');await expect(source).toHaveValue(edited);
 await expect.poll(savedCode).toBe(modified);
 await card.locator('.writer-crepe-graphic-edit').click();await page.keyboard.press('Escape');
 await expect(dialog).toBeHidden();await expect(source).toHaveValue(edited);
 await card.locator('.writer-crepe-graphic-edit').click();await dialog.locator('[data-html-delete]').click();
 await expect(dialog).toBeHidden();await expect(graphics).toHaveCount(3);
 await expect(source).toHaveValue(edited.replace(editedToken,''));
 await root.focus();await page.keyboard.press('Control+z');await expect(source).toHaveValue(edited);
 await expect(graphics).toHaveCount(4);await expect.poll(savedCode).toBe(modified);
 await page.reload();await expect(root).toBeVisible({timeout:30000});await expect(source).toHaveValue(edited);
 await expect(graphics.first().frameLocator('iframe').locator('p')).toHaveText('Edited HTML visual QA.');
 await page.locator('[data-writer-crepe-toggle]').click();await expect(source).toBeVisible();await expect(source).toHaveValue(edited);
});


test('default visual links and citations use selected text and native Markdown with undo and recovery',async({page})=>{
 await page.goto(fixture.origin+'/write/?new=1');
 const root=page.locator('[data-writer-crepe-root] .ProseMirror'),source=page.locator('#writer-body');
 await expect(root).toBeVisible({timeout:30000});
 const initial=await source.inputValue();
 const configs=await root.locator('section[data-writer-block]').evaluateAll(nodes=>nodes.map(n=>n.dataset.writerConfig));
 const paragraph=root.locator(':scope > p').filter({hasText:'Opening paragraph.'}),dialog=page.locator('[data-link-dialog]');
 // Establish the exact text range in the contenteditable surface. Home and
 // Shift+Arrow can move into the adjacent noneditable graphic in Chromium.
 async function selectText(target,text,from,to){
  await target.scrollIntoViewIfNeeded();
  await root.focus();
  await target.evaluate((el,{text,from,to})=>{
   const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
   let node;
   while(node=walker.nextNode()){
    const index=node.textContent.indexOf(text);
    if(index<0)continue;
    const selection=window.getSelection(),range=document.createRange();
    range.setStart(node,index+from);range.setEnd(node,index+to);
    selection.removeAllRanges();selection.addRange(range);
    return;
   }
   throw new Error('Expected editable text node not found: '+text);
  },{text,from,to});
 }
 await selectText(paragraph,'Opening paragraph.',0,7);
 // Prove the user selected real text before opening the host dialog.
 await expect.poll(()=>page.evaluate(()=>window.getSelection()?.toString())).toBe('Opening');
 await page.locator('[data-tool="link"]').click();
 await expect(dialog).toBeVisible();
 await expect(dialog.locator('[data-link-label]')).toHaveValue('Opening');
 await dialog.locator('[data-link-url]').fill('javascript:alert(1)');
 await dialog.locator('[data-link-insert]').click();
 await expect(dialog).toBeVisible();await expect(source).toHaveValue(initial);
 await expect(page.locator('[data-toast]')).toContainText('Enter a valid URL');
 await dialog.locator('[data-link-url]').fill('https://example.com/report');
 await dialog.locator('[data-link-insert]').click();
 await expect(dialog).toBeHidden();
 const linked=initial.replace('Opening paragraph.','[Opening](https://example.com/report) paragraph.');
 await expect(source).toHaveValue(linked);
 await expect(paragraph.locator('a')).toHaveAttribute('href','https://example.com/report');
 await root.focus();await page.keyboard.press('Control+z');await expect(source).toHaveValue(initial);
 await page.keyboard.press('Control+Shift+z');await expect(source).toHaveValue(linked);
 await selectText(paragraph.locator('a'),'Opening',1,1);
 await page.locator('[data-tool="link"]').click();
 await expect(dialog.locator('[data-link-label]')).toHaveValue('Opening');
 await expect(dialog.locator('[data-link-url]')).toHaveValue('https://example.com/report');
 await dialog.locator('[data-link-url]').fill('https://example.com/updated');
 await dialog.locator('[data-link-insert]').click();await expect(dialog).toBeHidden();
 const updated=linked.replace('https://example.com/report','https://example.com/updated');
 await expect(source).toHaveValue(updated);
 const closing=root.locator(':scope > p').filter({hasText:'Closing paragraph.'});
 await selectText(closing,'Closing paragraph.',18,18);
 await page.locator('[data-tool="citation"]').click();
 await expect(dialog.locator('[data-link-label]')).toHaveValue('Source');
 await dialog.locator('[data-link-url]').fill('/news/');
 await dialog.locator('[data-link-insert]').click();await expect(dialog).toBeHidden();
 const cited=updated.replace('Closing paragraph.','Closing paragraph.[Source](/news/)');
 await expect(source).toHaveValue(cited);
 await expect(closing.locator('a')).toHaveAttribute('href','/news/');
 await root.focus();await page.keyboard.press('Control+z');await expect(source).toHaveValue(updated);
 await page.keyboard.press('Control+Shift+z');await expect(source).toHaveValue(cited);
 await selectText(closing,'Closing paragraph.',0,0);
 await page.locator('[data-tool="link"]').click();
 await page.keyboard.press('Escape');await expect(dialog).toBeHidden();
 await expect(source).toHaveValue(cited);
 expect(await root.locator('section[data-writer-block]').evaluateAll(nodes=>nodes.map(n=>n.dataset.writerConfig))).toEqual(configs);
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('matlock-writer:new')).body)).toBe(cited);
 await page.reload();await expect(root).toBeVisible({timeout:30000});await expect(source).toHaveValue(cited);
});


test('default visual fight managers target the right matchup and save results as one undoable operation',async({page})=>{
 await page.goto(fixture.origin+'/write/?new=1');
 const root=page.locator('[data-writer-crepe-root] .ProseMirror'),source=page.locator('#writer-body');
 await expect(root).toBeVisible({timeout:30000});
 const initial=await source.inputValue(),graphics=root.locator('[data-writer-crepe-graphic]');
 await expect(graphics).toHaveCount(3);
 const taleToken=await graphics.first().getAttribute('data-writer-crepe-graphic');
 const fights=page.locator('[data-matchups-dialog]');
 await page.locator('[data-tool="matchups"]').click();
 const rows=fights.locator('[data-matchup-index]');
 await expect(rows).toHaveCount(2);
 await rows.nth(1).locator('[data-matchup-action="jump"]').click();
 await expect(fights).toBeHidden();
 await expect.poll(()=>page.evaluate(()=>window.getSelection()?.anchorNode?.parentElement?.closest('h2')?.textContent)).toBe('QA Fighter C vs. QA Fighter D');
 await page.locator('[data-tool="matchups"]').click();
 await rows.nth(0).getByRole('button',{name:'Edit Pick',exact:true}).click();
 await expect(page.locator('[data-pick-dialog]')).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(page.locator('[data-pick-dialog]')).toBeHidden();
 await expect(source).toHaveValue(initial);
 await page.locator('[data-tool="matchups"]').click();
 await rows.nth(0).locator('[data-matchup-action="add"][data-matchup-type="stats"]').click();
 const stats=page.locator('[data-stats-dialog]');
 await expect(stats).toBeVisible();
 await expect(stats.locator('[data-stats-fighter="a"]')).toHaveValue('QA Fighter A');
 await expect(stats.locator('[data-stats-fighter="b"]')).toHaveValue('QA Fighter B');
 await stats.locator('[data-stats-insert]').click();
 await expect(stats).toBeHidden();
 await expect(graphics).toHaveCount(4);
 const newStats=graphics.filter({has:page.locator('section[data-writer-block="stats"]')});
 const statsToken=await newStats.getAttribute('data-writer-crepe-graphic');
 const added=initial.replace(taleToken,taleToken+'\n\n'+statsToken);
 await expect(source).toHaveValue(added);
 const configs=()=>root.locator('section[data-writer-block="pick"]').evaluateAll(nodes=>nodes.map(n=>JSON.parse(decodeURIComponent(n.dataset.writerConfig))));
 const original=await configs();
 const manager=page.locator('[data-picks-manager-dialog]');
 await page.locator('[data-tool="picks-manager"]').click();
 const picks=manager.locator('[data-picks-manager-row]');
 await expect(picks).toHaveCount(2);
 await expect(picks.nth(0)).toContainText('QA Fighter A vs. QA Fighter B');
 await expect(picks.nth(1)).toContainText('QA Fighter C vs. QA Fighter D');
 await picks.nth(0).locator('[data-picks-manager-result]').fill('QA first result');
 await picks.nth(0).locator('[data-picks-manager-outcome]').selectOption('correct');
 await picks.nth(1).locator('[data-picks-manager-result]').fill('QA second result');
 await picks.nth(1).locator('[data-picks-manager-outcome]').selectOption('incorrect');
 await manager.locator('[data-picks-manager-save]').click();
 await expect(manager).toBeHidden();
 await expect(source).toHaveValue(added);
 const changed=await configs();
 expect(changed.map(c=>[c.officialResult,c.outcome])).toEqual([['QA first result','correct'],['QA second result','incorrect']]);
 expect(changed.map(c=>c.fighter)).toEqual(original.map(c=>c.fighter));
 await root.focus();await page.keyboard.press('Control+z');
 await expect.poll(configs).toEqual(original);await expect(source).toHaveValue(added);
 await page.keyboard.press('Control+Shift+z');
 await expect.poll(configs).toEqual(changed);await expect(source).toHaveValue(added);
 await page.locator('[data-tool="picks-manager"]').click();
 await picks.nth(0).locator('[data-picks-manager-result]').fill('Cancelled edit');
 await page.keyboard.press('Escape');await expect(manager).toBeHidden();
 await expect.poll(configs).toEqual(changed);
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('matlock-writer:new')).htmlBlocks.filter(b=>b.code.includes('QA%20first%20result')||b.code.includes('QA%20second%20result')).length)).toBe(2);
 await page.reload();await expect(root).toBeVisible({timeout:30000});await expect(source).toHaveValue(added);
 await expect.poll(configs).toEqual(changed);
});


test('default visual outline uses actual heading positions and selection counts without source edits',async({page})=>{
 await page.setViewportSize({width:1920,height:820});
 await page.goto(fixture.origin+'/write/?new=1');
 const root=page.locator('[data-writer-crepe-root] .ProseMirror'),source=page.locator('#writer-body');
 await expect(root).toBeVisible({timeout:30000});
 const initial=await source.inputValue(),graphic=root.locator('[data-writer-crepe-graphic]');
 await expect(graphic).toHaveCount(1);
 const graphicId=await graphic.getAttribute('data-writer-crepe-graphic');
 const config=await graphic.locator('section[data-writer-block]').getAttribute('data-writer-config');
 await expect(page.locator('[data-writer-ux-more]')).toBeHidden();
 await expect(page.locator('[data-insert="h2"]')).toBeHidden();
 await expect(page.locator('[data-autocorrect-toggle]')).toBeVisible();
 await expect(page.locator('[data-tool="citation"]')).toBeVisible();
 const modeMore=page.locator('[data-writer-mode-more]');
 if(!(await modeMore.evaluate(el=>el.open)))await modeMore.locator(':scope > summary').click();
 await page.locator('[data-wordtool="outline"]').click();
 await expect(modeMore).not.toHaveAttribute('open','');
 const outline=page.locator('[data-wordtools-outline]'),items=outline.locator('[data-wordtools-outline-offset]');
 await expect(outline).toBeVisible();
 await expect(items).toHaveCount(4);
 await expect(items.locator('strong')).toHaveText(['First fight','Notes','Second fight','Notes']);
 await items.nth(3).click();
 await expect(items.nth(3)).toHaveAttribute('aria-current','location');
 await expect.poll(()=>root.evaluate(el=>{
  const node=window.getSelection()?.anchorNode;
  const anchor=node?.nodeType===Node.ELEMENT_NODE?node:node?.parentElement;
  return [...el.querySelectorAll(':scope > h3')].indexOf(anchor?.closest('h3'));
 })).toBe(1);
 await expect(source).toHaveValue(initial);
 const second=root.locator(':scope > h3').last();
 await second.evaluate(el=>{
  const selection=window.getSelection(),range=document.createRange();
  const node=document.createTreeWalker(el,NodeFilter.SHOW_TEXT).nextNode();
  if(!node)throw new Error('Heading text node missing');
  range.setStart(node,node.length);range.collapse(true);
  selection.removeAllRanges();selection.addRange(range);
 });
 await expect.poll(()=>second.evaluate(el=>{
  const node=window.getSelection()?.anchorNode;
  return (node?.nodeType===Node.ELEMENT_NODE?node:node?.parentElement)?.closest('h3')===el;
 })).toBe(true);
 await page.keyboard.insertText(' updated');
 const edited=initial.replace('## Second fight\n\n### Notes','## Second fight\n\n### Notes updated');
 await expect(source).toHaveValue(edited);
 await expect(items.nth(3).locator('strong')).toHaveText('Notes updated');
 await page.keyboard.press('Control+z');
 await expect(source).toHaveValue(initial);
 await expect(items.nth(3).locator('strong')).toHaveText('Notes');
 const prose=root.locator(':scope > p').filter({hasText:'Closing paragraph.'});
 await prose.scrollIntoViewIfNeeded();
 await root.focus();
 await prose.evaluate(el=>{
  const range=document.createRange(),selection=window.getSelection();
  range.setStart(el.firstChild,0);range.setEnd(el.firstChild,'Closing paragraph'.length);
  selection.removeAllRanges();selection.addRange(range);
 });
 await expect.poll(()=>page.evaluate(()=>window.getSelection()?.toString())).toBe('Closing paragraph');
 await expect(page.locator('[data-wordtools-selection-stat]')).toContainText('2 words · 17 chars selected');
 await expect(items.nth(3)).toHaveAttribute('aria-current','location');
 await expect(source).toHaveValue(initial);
 expect(await graphic.getAttribute('data-writer-crepe-graphic')).toBe(graphicId);
 expect(await graphic.locator('section[data-writer-block]').getAttribute('data-writer-config')).toBe(config);
 await page.locator('[data-wordtool="outline-close"]').click();
 await expect(outline).toBeHidden();
 await page.locator('[data-writer-crepe-toggle]').click();
 await expect(source).toBeVisible();
 await expect(source).toHaveValue(initial);
 await expect(page.locator('[data-writer-ux-more]')).toBeVisible();
 await expect(page.locator('[data-autocorrect-toggle]')).toBeVisible();
});


test('default visual find replaces editable text while protecting graphics URLs and formatting',async({page})=>{
 await page.goto(fixture.origin+'/write/?new=1');
 const root=page.locator('[data-writer-crepe-root] .ProseMirror'),source=page.locator('#writer-body');
 await expect(root).toBeVisible({timeout:30000});
 const initial=await source.inputValue();
 const graphic=root.locator('[data-writer-crepe-graphic]'),image=root.locator('[data-writer-crepe-media="image"]');
 const token=await graphic.getAttribute('data-writer-crepe-graphic');
 const config=await graphic.locator('section[data-writer-block]').getAttribute('data-writer-config');
 const rawMedia=await image.getAttribute('data-writer-crepe-media-value');
 await expect(page.locator('[data-writer-ux-more]')).toBeHidden();
 await expect(page.locator('[data-wordtool="find"]')).toBeVisible();
 await page.locator('[data-wordtool="find"]').click();
 const dialog=page.locator('[data-wordtools-find-dialog]'),status=dialog.locator('[data-wordtools-find-status]');
 await expect(dialog).toBeVisible();
 await dialog.locator('[data-wordtools-find]').fill('Alpha');
 await dialog.locator('[data-wordtools-replace]').fill('Beta');
 await dialog.locator('[data-wordtools-whole-word]').check();
 await dialog.locator('[data-wordtools-match-case]').check();
 await expect(dialog.locator('[data-wordtools-find]')).toHaveValue('Alpha');
 await expect(dialog.locator('[data-wordtools-replace]')).toHaveValue('Beta');
 await dialog.locator('[data-wordtools-find-next]').click();
 await expect(status).toContainText('of 4');
 await expect(source).toHaveValue(initial);
 await dialog.locator('[data-wordtools-replace-all]').click();
 await expect(status).toHaveText('Replaced 4 matches.');
 const replaced=initial.replace('## Alpha fight','## Beta fight')
  .replace('Alpha fighter opens. **Alpha** closes. [Alpha](https://example.com/Alpha)','Beta fighter opens. **Beta** closes. [Beta](https://example.com/Alpha)');
 await expect(source).toHaveValue(replaced);
 await expect(root.locator(':scope > h2')).toHaveText('Beta fight');
 await expect(root.locator(':scope > p strong').first()).toHaveText('Beta');
 await expect(root.locator(':scope > p a').first()).toHaveAttribute('href','https://example.com/Alpha');
 await expect(root.locator(':scope > p code')).toHaveText('Alpha');
 expect(await image.getAttribute('data-writer-crepe-media-value')).toBe(rawMedia);
 expect(await graphic.getAttribute('data-writer-crepe-graphic')).toBe(token);
 expect(await graphic.locator('section[data-writer-block]').getAttribute('data-writer-config')).toBe(config);
 await dialog.locator('.writer-dialog-actions button[value="cancel"]').click();
 await expect(dialog).toBeHidden();
 await expect(root).toBeFocused();
 await page.keyboard.press('Control+z');await expect(source).toHaveValue(initial);
 await page.keyboard.press('Control+Shift+z');await expect(source).toHaveValue(replaced);
 await page.keyboard.press('Control+h');
 await expect(dialog).toBeVisible();
 await dialog.locator('[data-wordtools-match-case]').uncheck();
 await dialog.locator('[data-wordtools-find]').fill('Alpha');
 await dialog.locator('[data-wordtools-replace]').fill('Gamma');
 await dialog.locator('[data-wordtools-replace-one]').click();
 await expect(status).toHaveText('Replaced 1 match.');
 const final=replaced.replace('alpha fighter ends.','Gamma fighter ends.');
 await expect(source).toHaveValue(final);
 await dialog.locator('.writer-dialog-actions button[value="cancel"]').click();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('matlock-writer:new')).body)).toBe(final);
 await page.reload();await expect(root).toBeVisible({timeout:30000});
 await expect(source).toHaveValue(final);
 await page.locator('[data-writer-crepe-toggle]').click();await expect(source).toBeVisible();
 await expect(page.locator('[data-writer-ux-more]')).toBeVisible();
});


test('default visual autocorrect reuses fighter names and learned exceptions without rewriting other content',async({page})=>{
 await page.goto(fixture.origin+'/write/?new=1');
 const root=page.locator('[data-writer-crepe-root] .ProseMirror'),source=page.locator('#writer-body');
 await expect(root).toBeVisible({timeout:30000});
 const initial=await source.inputValue(),toggle=page.locator('[data-autocorrect-toggle]'),feedback=page.locator('[data-autocorrect-status]');
 await expect(toggle).toHaveAttribute('aria-pressed','true');
 const graphic=root.locator('[data-writer-crepe-graphic]'),token=await graphic.getAttribute('data-writer-crepe-graphic');
 const config=await graphic.locator('section[data-writer-block]').getAttribute('data-writer-config');
 await expect(toggle).toHaveAttribute('title',/Fighter-aware for 2 article names/i,{timeout:20000});
 const prose=root.locator(':scope > p').filter({hasText:'Closing paragraph.'});
 async function endOfProse(){
  await prose.click();
  await page.keyboard.press('End');
 }
 await endOfProse();
 await page.keyboard.type(' teh.');
 await expect(source).toHaveValue(initial.replace('Closing paragraph.','Closing paragraph. the.'));
 await expect(feedback).toContainText('Fixed teh');
 await expect(feedback).toHaveAttribute('data-autocorrect-undo','true');
 await feedback.click();
 const restored=initial.replace('Closing paragraph.','Closing paragraph. teh.');
 await expect(source).toHaveValue(restored);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('matlock-writer:autocorrect-ignore')||'[]'))).toContain('teh');
 await endOfProse();
 await page.keyboard.type(' teh.');
 await expect(source).toHaveValue(restored.replace('Closing paragraph. teh.','Closing paragraph. teh. teh.'));
 await endOfProse();
 await page.keyboard.type(' Oliviera.');
 const corrected=restored.replace('Closing paragraph. teh.','Closing paragraph. teh. teh. Oliveira.');
 await expect(source).toHaveValue(corrected);
 await expect(feedback).toContainText('Fixed Oliviera');
 await page.keyboard.press('Control+z');
 const uncorrected=corrected.replace('Oliveira.','Oliviera');
 await expect(source).toHaveValue(uncorrected);
 await page.keyboard.press('Control+Shift+z');
 await expect(source).toHaveValue(corrected);
 await toggle.click();
 await expect(toggle).toHaveAttribute('aria-pressed','false');
 await endOfProse();await page.keyboard.type(' figher.');
 const final=corrected.replace('Closing paragraph. teh. teh. Oliveira.','Closing paragraph. teh. teh. Oliveira. figher.');
 await expect(source).toHaveValue(final);
 await expect(root.locator(':scope > p code')).toHaveText('teh');
 expect(await graphic.getAttribute('data-writer-crepe-graphic')).toBe(token);
 expect(await graphic.locator('section[data-writer-block]').getAttribute('data-writer-config')).toBe(config);
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('matlock-writer:new')).body)).toBe(final);
 await page.reload();await expect(root).toBeVisible({timeout:30000});
 await expect(toggle).toHaveAttribute('aria-pressed','false');
 await expect(source).toHaveValue(final);
 await page.locator('[data-writer-crepe-toggle]').click();
 await expect(source).toBeVisible();
 await expect(toggle).toHaveAttribute('aria-pressed','false');
});
