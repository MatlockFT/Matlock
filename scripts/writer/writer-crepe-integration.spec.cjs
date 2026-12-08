const {test,expect}=require('@playwright/test');
const fs=require('node:fs'),path=require('node:path');
const {startWriterFixture}=require('./writer-preview-fixture.cjs');
let fixture;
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
   ? fullBody : 'Opening paragraph.\n\n'+cards.join('\n\n')+'\n\nClosing paragraph.\n';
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


test('file paste and drop use no temporary URLs and retain the existing source',async({page})=>{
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
 await expect(page.locator('[data-toast]')).toContainText('Switch to Markdown editor to upload');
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
 await expect(page.locator('[data-autocorrect-toggle]')).toBeHidden();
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
