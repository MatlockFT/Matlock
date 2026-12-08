// User interaction QA, independent of the feature/data integrity suite.
// All clicks use Playwright's normal actionability checks, never force.
// External services and GitHub are mocked; real publishing is impossible.
const {test,expect}=require('@playwright/test');
test.use({actionTimeout:10000});
const fs=require('node:fs'),path=require('node:path');
const {startWriterFixture}=require('./writer-preview-fixture.cjs');
let fixture,base;
test.beforeAll(async()=>{
 fixture=process.env.WRITER_INTERACTION_BASE_URL
   ?{origin:new URL(process.env.WRITER_INTERACTION_BASE_URL).origin,close:async()=>{}}
   :await startWriterFixture();
 base=fixture.origin+'/write/';
});
test.afterAll(async()=>fixture.close());
const card=fs.readFileSync(path.join(__dirname,'../../_posts/2026-11-12-ufc-335-oliveira-vs-lopes.md'),'utf8')
 .match(/<section\b(?=[^>]*data-writer-block="pick")[\s\S]*?<\/section>/i)?.[0];
const imagePath='assets/uploads/articles/2026/12/qa/used-image.png';
const missingImagePath='assets/uploads/articles/2026/12/qa/missing-image.png';
const publishedImagePath='assets/uploads/articles/2026/12/qa/published-image.png';
const articleBody='Opening QA paragraph.\n\n## Charles Oliveira vs. Diego Lopes\n\n'+
 (card||'')+'\n\n'+Array.from({length:24},(_,i)=>
 '## QA Section '+(i+1)+'\n\n'+('This is paragraph '+(i+1)+' for independent scrolling and interaction checks. ').repeat(5).trim()
 ).join('\n\n')+'\n\nFinal QA paragraph.\n';
const records=[
 {name:'2026-12-01-qa-draft.md',title:'QA Draft Alpha',status:'draft',image:'/'+imagePath,body:'Draft article body.\n\n![Cover](/'+imagePath+')'},
 {name:'2026-12-02-qa-scheduled.md',title:'QA Scheduled Beta',status:'scheduled',image:'/'+missingImagePath,body:'Scheduled article body.'},
 {name:'2026-12-03-qa-published.md',title:'QA Published Gamma',status:'published',image:'/'+publishedImagePath,body:'Published article body.'}
].map((record,i)=>({...record,path:'_posts/'+record.name,sha:'qa-sha-'+i}));
function markdown(record){
 return '---\nlayout: post\ntitle: '+record.title+'\ndescription: QA library fixture\ncategory: Breakdown\ndate: '+record.name.slice(0,10)+'\npublished: '+(record.status==='published')+
 (record.status==='scheduled'?'\npublish_at: "2099-12-31T12:00:00Z"':'')+
 (record.image?'\nimage:\n  path: '+record.image:'')+'\n---\n\n'+record.body;
}
async function mockWriter(page,visual){
 expect(card).toBeTruthy();
 const writes=[];
 const headers={'access-control-allow-origin':fixture.origin,'access-control-allow-credentials':'true',
  'access-control-allow-headers':'authorization,content-type,accept,x-github-api-version','access-control-allow-methods':'GET,OPTIONS'};
 await page.route('**/*',route=>new URL(route.request().url()).origin===fixture.origin?route.continue():route.abort());
 await page.route('**/assets/data/writer-fighters.json?*',route=>route.fulfill({json:{schemaVersion:1,fighters:[]}}));
 await page.route('https://mmamatlock-writer-auth.fighttalkmma.workers.dev/**',route=>route.fulfill({status:401,headers,body:'{}'}));
 await page.route('https://api.github.com/**',route=>{
  const req=route.request(),url=new URL(req.url()),pathname=decodeURIComponent(url.pathname);
  const respond=(data,status=200)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(data)});
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(req.method()!=='GET'){writes.push({method:req.method(),pathname});return respond({message:'Interaction QA is read-only'},403);}
  if(pathname.endsWith('/Matlock'))return respond({owner:{login:'MatlockFT'},name:'Matlock'});
  if(pathname.endsWith('/contents/_posts'))return respond(records.map(({name,path,sha})=>({name,path,sha,type:'file'})));
  const record=records.find(record=>pathname.endsWith('/contents/'+record.path));
  if(record)return respond({name:record.name,path:record.path,sha:record.sha,content:Buffer.from(markdown(record)).toString('base64')});
  if(pathname.endsWith('/commits'))return respond([{sha:'qa1234567',html_url:'https://github.com/MatlockFT/Matlock/commit/qa1234567',commit:{message:'QA history entry',committer:{date:'2026-12-01T12:00:00Z'}}}]);
  if(pathname.endsWith('/git/trees/main'))return respond({truncated:false,tree:[
   {path:imagePath,type:'blob',sha:'qa-image',size:100},
   {path:'assets/uploads/articles/2026/12/qa/unused-clip.mp4',type:'blob',sha:'qa-video',size:200}
  ]});
  if(pathname.endsWith('/releases'))return respond([]);
  return respond({message:'Not Found'},404);
 });
 await page.addInitScript(({visual,body})=>{
  if(!localStorage.getItem('matlock-writer:editor-mode'))localStorage.setItem('matlock-writer:editor-mode',visual?'visual':'markdown');
  if(!localStorage.getItem('mma-writer-view-mode'))localStorage.setItem('mma-writer-view-mode','write');
  if(!localStorage.getItem('matlock-writer:new'))localStorage.setItem('matlock-writer:new',JSON.stringify({
   title:'Writer Interaction QA',description:'Read-only interface checks.',category:'Breakdown',filename:'2026-12-08-writer-interaction-qa.md',
   body,htmlBlocks:[],currentPath:'',currentSha:'',currentPublished:false,savedAt:Date.now()
  }));
 },{visual,body:articleBody});
 return writes;
}
const source=page=>page.locator('#writer-body');
const root=page=>page.locator('[data-writer-crepe-root] .ProseMirror');
const modeMenu=page=>page.locator('[data-writer-mode-more]');
const app=page=>page.locator('[data-writer-app]');
async function surface(page,visual){
 const field=visual?root(page):source(page);
 await expect(field).toBeVisible({timeout:30000});
 if(visual)await expect(source(page)).toBeHidden();
 return field;
}
async function openEditor(page,visual){
 await page.goto(base+'?new=1');
 await expect(app(page)).toHaveAttribute('data-writer-layout-ready','true');
 await surface(page,visual);
}
async function openDetails(details){
 if(!(await details.evaluate(el=>el.open)))await details.locator(':scope > summary').click();
 await expect(details).toHaveAttribute('open','');
}
async function selectVisible(select,value){
 await select.click({trial:true});
 await select.selectOption(value);
 await expect(select).toHaveValue(value);
}
async function modeAction(page,selector){
 await openDetails(modeMenu(page));
 await modeMenu(page).locator(selector).click();
 await expect(modeMenu(page)).not.toHaveAttribute('open','');
}
async function caret(page,visual){
 if(visual){
  await root(page).locator(':scope > p').first().click();
  await page.keyboard.press('End');
 }else{
  await source(page).click();
  await page.keyboard.press('Control+Home');
 }
}
async function assertDialog(page,dialog){
 await expect(dialog).toBeVisible();
 await expect(page.locator('dialog[open]')).toHaveCount(1);
 expect(await dialog.evaluate(el=>el.contains(document.activeElement))).toBe(true);
 const box=await dialog.boundingBox(),viewport=page.viewportSize();
 expect(box.x).toBeGreaterThanOrEqual(-1);
 expect(box.x+box.width).toBeLessThanOrEqual(viewport.width+1);
 // Keyboard focus and closing must work even if the dialog has scrolling
 // content. Do not demand that the entire form fit inside the screen.
 await page.keyboard.press('Tab');
 expect(await dialog.evaluate(el=>el.contains(document.activeElement))).toBe(true);
}
async function closeDialog(page,dialog,method='escape'){
 if(method==='escape')await page.keyboard.press('Escape');
 else if(method==='header')await dialog.locator('header .writer-dialog-close').click();
 else await dialog.locator('footer button[value="cancel"]').click();
 await expect(dialog).toBeHidden();
 await expect(page.locator('dialog[open]')).toHaveCount(0);
 await expect.poll(()=>dialog.evaluate(el=>el.contains(document.activeElement))).toBe(false);
}

for(const visual of [false,true]){
 const mode=visual?'visual':'Markdown';
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  const desktop=viewport.width>1000;
  test.describe(mode+' '+(desktop?'desktop':'phone-width'),()=>{
   test.use({viewport});
   test('menus, article details, view switches, scroll, layout and export buttons',async({page})=>{
    test.setTimeout(120000);
    const writes=await mockWriter(page,visual),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await openEditor(page,visual);
    const initial=await source(page).inputValue();
    const details=page.locator('.writer-article-details'),advanced=details.locator('.writer-meta-advanced');
    await openDetails(details);
    await openDetails(advanced);
    await selectVisible(advanced.locator('[data-field="imagePosition"]'),'center top');
    const spoiler=advanced.locator('[data-field="spoilerWarning"]');
    await spoiler.setChecked(!(await spoiler.isChecked()));
    await expect(source(page)).toHaveValue(initial);
    await advanced.locator(':scope > summary').click();
    await expect(advanced).not.toHaveAttribute('open','');
    await details.locator(':scope > summary').click();
    await expect(details).not.toHaveAttribute('open','');
    // Dismiss by outside click, by Escape and by keyboard activation.
    await openDetails(modeMenu(page));
    await page.locator('[data-view="write"]').click();
    await expect(modeMenu(page)).not.toHaveAttribute('open','');
    await modeMenu(page).locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(modeMenu(page)).toHaveAttribute('open','');
    await page.keyboard.press('Escape');
    await expect(modeMenu(page)).not.toHaveAttribute('open','');
    await expect(modeMenu(page).locator('summary')).toBeFocused();
    for(const width of ['wide','full','normal']){
     await modeAction(page,'[data-writer-ux-width="'+width+'"]');
     await expect(app(page)).toHaveAttribute('data-writer-ux-width',width);
    }
    if(!visual){
     const more=page.locator('[data-writer-ux-more]');
     await openDetails(more);
     await expect(more.locator('[data-wordtool="find"]')).toBeVisible();
     await page.keyboard.press('Escape');
     await expect(more).not.toHaveAttribute('open','');
    }
    const workspace=page.locator('[data-workspace]'),preview=page.locator('.writer-preview-pane');
    for(const view of ['split','preview','write','split']){
     await page.locator('[data-view="'+view+'"]').click();
     await expect(workspace).toHaveAttribute('data-view-mode',view);
     await expect(page.locator('[data-view="'+view+'"]')).toHaveAttribute('aria-pressed','true');
     if(view==='preview')await expect(page.locator('.writer-editor-pane')).toBeHidden();
     else await surface(page,visual);
     if(view==='write')await expect(preview).toBeHidden();
     else await expect(preview).toBeVisible();
    }
    const frame=page.locator('[data-preview-frame]');
    // Both preview-size controls are exposed at desktop and phone widths.
    // Exercise the actual buttons and ensure the selected state agrees
    // with the preview frame without changing the article.
    for(const size of ['mobile','desktop']){
     const button=page.locator('button[data-preview-size="'+size+'"]');
     await button.click();
     await expect(frame).toHaveAttribute('data-preview-size',size);
     await expect(button).toHaveAttribute('aria-pressed','true');
     await expect(page.locator('button[data-preview-size="'+(size==='mobile'?'desktop':'mobile')+'"]')).toHaveAttribute('aria-pressed','false');
    }
    // The preview itself is not a size toggle. Clicking its content
    // must leave the selected button and saved preference unchanged.
    await frame.locator('[data-preview-content] > p').first().click();
    await expect(frame).toHaveAttribute('data-preview-size','desktop');
    await expect(frame).not.toHaveAttribute('aria-pressed',/true|false/);
    await expect(page.locator('button[data-preview-size="desktop"]')).toHaveAttribute('aria-pressed','true');
    expect(await page.evaluate(()=>localStorage.getItem('mma-writer-preview-size'))).toBe('desktop');
    const theme=await frame.getAttribute('data-preview-theme');
    await page.locator('[data-preview-theme-toggle]').click();
    await expect(frame).not.toHaveAttribute('data-preview-theme',theme);
    await page.locator('[data-preview-theme-toggle]').click();
    await expect(frame).toHaveAttribute('data-preview-theme',theme);
    if(visual){
     const editor=page.locator('[data-writer-crepe-root]'),theme=await editor.getAttribute('data-crepe-theme');
     await page.locator('[data-writer-crepe-theme-toggle]').click();
     await expect(editor).not.toHaveAttribute('data-crepe-theme',theme);
     await page.locator('[data-writer-crepe-theme-toggle]').click();
     await expect(editor).toHaveAttribute('data-crepe-theme',theme);
    }
    const autocorrect=page.locator('[data-autocorrect-toggle]'),enabled=await autocorrect.getAttribute('aria-pressed');
    await autocorrect.click();await expect(autocorrect).not.toHaveAttribute('aria-pressed',enabled);
    await autocorrect.click();await expect(autocorrect).toHaveAttribute('aria-pressed',enabled);
    if(desktop){
     const splitter=page.locator('[data-writer-splitter]'),before=Number(await splitter.getAttribute('aria-valuenow'));
     await splitter.focus();await page.keyboard.press('ArrowRight');
     expect(Number(await splitter.getAttribute('aria-valuenow'))).toBeGreaterThan(before);
     await splitter.hover();
     const box=await splitter.boundingBox();
     expect(await splitter.evaluate(el=>{
      const b=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
     })).toBe(true);
     await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
     await page.mouse.down();await page.mouse.move(box.x+box.width/2-75,box.y+box.height/2,{steps:8});await page.mouse.up();
     await expect.poll(async()=>Number(await splitter.getAttribute('aria-valuenow'))).toBeLessThan(before+2);
     await expect(page.locator('body')).not.toHaveClass(/writer-is-resizing/);
     await splitter.focus();await page.keyboard.press('Home');
     await expect(splitter).toHaveAttribute('aria-valuenow','50');
     // Real wheel input in each scrollable surface. Reading either column
     // must not move the other, and the toolbar remains actionable.
     const scroll=visual?page.locator('[data-writer-crepe-root]'):source(page);
     await scroll.hover();const beforePreview=await preview.evaluate(el=>el.scrollTop);
     const beforeEditor=await scroll.evaluate(el=>el.scrollTop);
     await page.mouse.wheel(0,1100);
     await expect.poll(()=>scroll.evaluate(el=>el.scrollTop)).toBeGreaterThan(beforeEditor+50);
     expect(Math.abs(await preview.evaluate(el=>el.scrollTop)-beforePreview)).toBeLessThanOrEqual(3);
     const editorTop=await scroll.evaluate(el=>el.scrollTop);
     await preview.hover();await page.mouse.wheel(0,1000);
     await expect.poll(()=>preview.evaluate(el=>el.scrollTop)).toBeGreaterThan(beforePreview+50);
     expect(Math.abs(await scroll.evaluate(el=>el.scrollTop)-editorTop)).toBeLessThanOrEqual(3);
    }else{
     await page.locator('[data-view="write"]').click();
     const writing=await surface(page,visual);
     if(visual){await writing.locator(':scope > p').last().scrollIntoViewIfNeeded();await expect(writing.locator(':scope > p').last()).toBeInViewport();}
     else{await writing.click();await page.keyboard.press('Control+End');await expect(writing).toBeInViewport();}
     expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
    }
    await modeAction(page,'[data-wordtool="outline"]');
    const outline=page.locator('[data-wordtools-outline]');
    await expect(outline).toBeVisible();
    await outline.locator('[data-wordtools-outline-offset]').filter({hasText:'QA Section 24'}).click();
    await expect(outline.locator('[data-wordtools-outline-offset]').filter({hasText:'QA Section 24'})).toHaveAttribute('aria-current','location');
    await outline.locator('[data-wordtool="outline-close"]').click();await expect(outline).toBeHidden();
    await page.locator('[data-view="split"]').click();
    await modeAction(page,'[data-wordtool="focus"]');
    await expect(app(page)).toHaveClass(/writer-wordtools-focus/);
    await expect(preview).toBeHidden();
    // Escape in a dialog should not exit the underlying focus layout.
    await caret(page,visual);await page.locator('[data-tool="image"]').click();
    await closeDialog(page,page.locator('[data-image-dialog]'));
    await expect(app(page)).toHaveClass(/writer-wordtools-focus/);
    await page.keyboard.press('Escape');await expect(app(page)).not.toHaveClass(/writer-wordtools-focus/);
    await modeAction(page,'[data-wordtool="fullscreen"]');
    await expect(page.locator('body')).toHaveClass(/writer-wordtools-fullscreen/);
    await page.keyboard.press('Escape');await expect(page.locator('body')).not.toHaveClass(/writer-wordtools-fullscreen/);
    await page.locator('[data-view="write"]').click();
    await page.locator('[data-writer-crepe-toggle]').click();await surface(page,!visual);
    await page.locator('[data-writer-crepe-toggle]').click();await surface(page,visual);
    await expect(source(page)).toHaveValue(initial);
    await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:fixture.origin});
    await page.locator('[data-copy-markdown]').click();
    await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toContain('Final QA paragraph.');
    const downloadEvent=page.waitForEvent('download');
    await page.locator('[data-download-markdown]').click();
    const download=await downloadEvent;
    expect(download.suggestedFilename()).toBe('2026-12-08-writer-interaction-qa.md');
    const exported=fs.readFileSync(await download.path(),'utf8');
    expect(exported).toContain('Final QA paragraph.');
    expect(exported).toContain('data-writer-block="pick"');
    expect(exported).not.toContain('[HTML VISUAL ·');
    await expect(source(page)).toHaveValue(initial);
    expect(writes).toEqual([]);
    expect(errors).toEqual([]);
   });
   test('all rich-tool dialogs, dropdown dependencies, row buttons, keyboard and cancellation',async({page})=>{
    test.setTimeout(120000);
    const writes=await mockWriter(page,visual);
    await openEditor(page,visual);
    const initial=await source(page).inputValue();
    const cases=[
     ['link','link','header'],['citation','link','footer'],['image','image','escape'],
     ['video','video','header'],['youtube','youtube','footer'],['x','x','escape'],
     ['stats','stats','header'],['tale','tale','footer'],['prediction','pick','escape'],
     ['matchups','matchups','header'],['picks-manager','picks-manager','footer'],['html','html','escape']
    ];
    for(const [tool,name,close] of cases){
     await test.step(tool,async()=>{
      await caret(page,visual);
      await page.locator('[data-tool="'+tool+'"]').click();
      const dialog=page.locator('[data-'+name+'-dialog]');
      await assertDialog(page,dialog);
      if(tool==='image'){
       const flow=dialog.locator('[data-inline-image-flow]'),align=dialog.locator('[data-inline-image-align]'),width=dialog.locator('[data-inline-image-width]');
       await selectVisible(flow,'wrap');await expect(align).toHaveValue('left');await expect(width).toHaveValue('medium');
       // Playwright's disabled-state matcher misreports native option
       // elements in this browser. Assert their actual HTML disabled state.
       await expect(align.locator('option[value="center"]')).toHaveAttribute('disabled','');
       await expect(width.locator('option[value="full"]')).toHaveAttribute('disabled','');
       await selectVisible(align,'right');await selectVisible(width,'small');
       await selectVisible(flow,'break');await selectVisible(align,'center');await selectVisible(width,'full');
       // A modal must not open another dialog or save a partial edit via
       // article-level shortcuts.
       await page.keyboard.press('Control+h');await expect(page.locator('dialog[open]')).toHaveCount(1);
       await page.keyboard.press('Control+s');await expect(page.locator('dialog[open]')).toHaveCount(1);
      }else if(tool==='video'){
       const history=dialog.locator('[data-video-history-details]');
       await openDetails(history);await history.locator(':scope > summary').click();await expect(history).not.toHaveAttribute('open','');
      }else if(tool==='stats'){
       const rows=dialog.locator('[data-stats-row-list] .writer-comparison-row');
       await dialog.locator('[data-stats-preset="blank"]').click();await expect(rows).toHaveCount(0);
       for(const label of ['First QA row','Second QA row']){
        await dialog.locator('[data-stats-add-row]').click();
        await rows.last().locator('[data-structured-label]').fill(label);
       }
       await rows.last().locator('[data-structured-action="up"]').click();
       await expect(rows.first().locator('[data-structured-label]')).toHaveValue('Second QA row');
       await rows.first().locator('[data-structured-action="down"]').click();
       await expect(rows.first().locator('[data-structured-label]')).toHaveValue('First QA row');
       await rows.last().locator('[data-structured-action="remove"]').click();await expect(rows).toHaveCount(1);
       await dialog.locator('[data-stats-preset="ufc"]').click();expect(await rows.count()).toBeGreaterThan(1);
      }else if(tool==='tale'){
       const rows=dialog.locator('[data-tale-form-list="a"] .writer-recent-row');
       const count=await rows.count();
       await dialog.locator('[data-tale-form-add="a"]').click();await expect(rows).toHaveCount(count+1);
       await selectVisible(rows.last().locator('[data-recent-result]'),'NC');
       await rows.last().locator('[data-recent-opponent]').fill('QA Opponent');
       await rows.last().locator('[data-structured-action="remove"]').click();await expect(rows).toHaveCount(count);
       const comparisons=dialog.locator('[data-tale-row-list] .writer-comparison-row');
       const oldCount=await comparisons.count();
       await dialog.locator('[data-tale-row-add]').click();await expect(comparisons).toHaveCount(oldCount+1);
       await comparisons.last().locator('[data-structured-action="remove"]').click();await expect(comparisons).toHaveCount(oldCount);
      }else if(tool==='prediction'){
       await selectVisible(dialog.locator('[data-pick-method]'),'Submission');
       await selectVisible(dialog.locator('[data-pick-round]'),'Round 3');
       await selectVisible(dialog.locator('[data-pick-outcome]'),'void');
      }else if(tool==='matchups'){
       await expect(dialog.locator('[data-matchups-list]')).toContainText('Charles Oliveira vs. Diego Lopes');
      }else if(tool==='picks-manager'){
       await expect(dialog.locator('[data-picks-manager-row]')).toHaveCount(1);
       await selectVisible(dialog.locator('[data-picks-manager-outcome]'),'incorrect');
      }
      await closeDialog(page,dialog,close);
      await expect(source(page)).toHaveValue(initial);
      await surface(page,visual);
     });
    }
    await caret(page,visual);
    if(!visual)await openDetails(page.locator('[data-writer-ux-more]'));
    await page.locator('[data-wordtool="find"]').click();
    const find=page.locator('[data-wordtools-find-dialog]');
    await assertDialog(page,find);
    await find.locator('[data-wordtools-find]').fill('QA Section');
    await find.locator('[data-wordtools-whole-word]').check();
    await find.locator('[data-wordtools-match-case]').check();
    await closeDialog(page,find,'footer');
    // Unauthenticated save opens the connection dialog, not a network write.
    await page.locator('[data-save-draft]').click();
    const connect=page.locator('[data-connect-dialog]');
    await expect(connect).toBeVisible();
    await closeDialog(page,connect,'header');
    await expect(source(page)).toHaveValue(initial);
    expect(writes).toEqual([]);
   });
  });
 }
 test(mode+' library, media, history, navigation and safe cancellation',async({page})=>{
  test.setTimeout(120000);
  await page.setViewportSize({width:1440,height:900});
  const writes=await mockWriter(page,visual);
  await openEditor(page,visual);
  const initial=await source(page).inputValue();
  await page.locator('[data-live-writer-toggle]').click();
  await expect(page.locator('[data-live-writer-toggle]')).toHaveAttribute('aria-expanded','true');
  await page.locator('[data-live-writer-close]').click();
  await expect(page.locator('[data-live-writer-toggle]')).toHaveAttribute('aria-expanded','false');
  await page.locator('[data-show-library]').click();
  await expect(page.locator('[data-library-view]')).toBeVisible();
  for(const button of ['save-draft','schedule','publish'])await expect(page.locator('[data-'+button+']')).toBeHidden();
  await page.locator('[data-github-connect]').click();
  const connect=page.locator('[data-connect-dialog]');
  await openDetails(connect.locator('.writer-token-fallback'));
  await connect.locator('[data-github-token]').fill('github_pat_qa_fake');
  await connect.locator('[data-github-authorize]').click();
  await expect(page.locator('[data-github-status]')).toContainText('Connected to MatlockFT/Matlock');
  await expect(page.locator('[data-library-path]')).toHaveCount(3);
  for(const status of ['draft','scheduled','published']){
   await page.locator('[data-library-filter="'+status+'"]').click();
   await expect(page.locator('[data-library-filter="'+status+'"]')).toHaveAttribute('aria-pressed','true');
   await expect(page.locator('[data-library-path]')).toHaveCount(1);
   await expect(page.locator('[data-library-path] h3')).toHaveText(records.find(record=>record.status===status).title);
  }
  await page.locator('[data-library-filter="all"]').click();
  const search=page.locator('[data-library-search]');
  await search.fill('Gamma');await expect(page.locator('[data-library-path]')).toHaveCount(1);
  await search.fill('no matching fixture');await expect(page.locator('[data-library-path]')).toHaveCount(0);
  await search.fill('');await expect(page.locator('[data-library-path]')).toHaveCount(3);
  const draft=page.locator('[data-library-path="'+records[0].path+'"]');
  page.once('dialog',dialog=>dialog.dismiss());
  await draft.locator('[data-library-delete]').click();await expect(draft).toBeVisible();
  await draft.locator('[data-library-edit]').click();await surface(page,visual);
  await expect(source(page)).toHaveValue(records[0].body);
  await modeAction(page,'[data-history]');
  const history=page.locator('[data-history-dialog]');
  await expect(history.locator('[data-history-list]')).toContainText('QA history entry');
  await closeDialog(page,history,'footer');
  await expect(modeMenu(page).locator('summary')).toBeFocused();
  await page.locator('[data-show-media-library]').click();
  await expect(page.locator('[data-media-library-view]')).toBeVisible();
  const media=page.locator('[data-media-key]');
  await expect(media).toHaveCount(2);
  for(const kind of ['image','video','unused']){
   await page.locator('[data-media-filter="'+kind+'"]').click();
   await expect(page.locator('[data-media-filter="'+kind+'"]')).toHaveAttribute('aria-pressed','true');
   await expect(media).toHaveCount(1);
  }
  await page.locator('[data-media-filter="all"]').click();await expect(media).toHaveCount(2);
  await page.locator('[data-media-library-search]').fill('QA Draft Alpha');await expect(media).toHaveCount(1);
  await expect(media).toContainText('used-image.png');
  page.once('dialog',dialog=>dialog.dismiss());
  await media.locator('[data-media-delete]').click();await expect(media).toHaveCount(1);
  await page.locator('[data-media-library-search]').fill('');
  await page.locator('[data-media-refresh]').click();await expect(media).toHaveCount(2);
  await media.filter({hasText:'used-image.png'}).locator('[data-media-open-article]').click();await surface(page,visual);
  await expect(source(page)).toHaveValue(records[0].body);
  await page.locator('[data-show-library]').click();
  const local=page.locator('[data-library-local-draft]');
  await expect(local).toBeVisible();await local.locator('[data-library-resume-local]').click();
  await surface(page,visual);await expect(source(page)).toHaveValue(initial);
  expect(writes).toEqual([]);
 });
}


test('Markdown reopen never moves the cursor during immediate typing',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 const writes=await mockWriter(page,false);
 await page.addInitScript(()=>{
  localStorage.setItem('matlock-writer:position:new',JSON.stringify({
   version:1,editorScrollTop:200,editorScrollLeft:0,selectionStart:900,selectionEnd:900,
   selectionDirection:'none',editorFocused:true,previewScrollTop:0,previewAnchorIndex:-1
  }));
 });
 await page.goto(base);
 await expect(page.locator('[data-library-local-draft]')).toBeVisible();
 await expect(app(page)).toHaveAttribute('data-writer-layout-ready','true');
 await page.locator('[data-library-resume-local]').click();
 const field=await surface(page,false);
 const original=await field.inputValue();
 const index=original.indexOf('Opening QA paragraph.')+'Opening QA paragraph.'.length;
 await field.evaluate((el,index)=>{el.focus();el.setSelectionRange(index,index)},index);
 const addition=' CURSOR_SENTINEL ';
 await page.keyboard.type(addition,{delay:5});
 await expect(field).toHaveValue(original.slice(0,index)+addition+original.slice(index));
 expect(await field.evaluate(el=>el.selectionStart)).toBe(index+addition.length);
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('matlock-writer:position:new')).selectionStart)).toBe(index+addition.length);
 expect(writes).toEqual([]);
});

test('visual reload and library return preserve native position and independent reading scroll',async({page})=>{
 test.setTimeout(90000);
 await page.setViewportSize({width:1440,height:900});
 const writes=await mockWriter(page,true);
 await openEditor(page,true);
 const original=await source(page).inputValue();
 await page.locator('[data-view="split"]').click();
 const scroll=page.locator('[data-writer-crepe-root]'),preview=page.locator('.writer-preview-pane');
 const heading=root(page).locator(':scope > h2').filter({hasText:/^QA Section 17$/});
 const previewHeading=page.locator('[data-preview-content] > h2').filter({hasText:/^QA Section 17$/});
 // The same heading navigation available in Markdown now targets the
 // actual visual heading, not the hidden source textarea.
 await previewHeading.click();
 await expect(root(page)).toBeFocused();
 await expect.poll(()=>page.evaluate(()=>window.getSelection()?.anchorNode?.parentElement?.closest('h2')?.textContent)).toBe('QA Section 17');
 await page.keyboard.press('End');
 await page.keyboard.press('Shift+Home');
 const selected=await page.evaluate(()=>window.getSelection().toString());
 expect(selected).toBe('QA Section 17');
 // Scroll preview independently by wheel without changing the selection.
 await preview.hover();
 await page.mouse.wheel(0,-600);
 await expect.poll(()=>scroll.evaluate(el=>el.scrollTop)).toBeGreaterThan(200);
 await expect.poll(()=>preview.evaluate(el=>el.scrollTop)).toBeGreaterThan(100);
 await expect.poll(()=>page.evaluate(()=>{
  const p=JSON.parse(localStorage.getItem('matlock-writer:position:new')||'{}');
  return Boolean(p.visual?.focused&&p.visual?.selection?.anchor!==p.visual?.selection?.head&&p.visual?.scrollTop>200&&p.previewScrollTop>100);
 })).toBe(true);
 const position=await page.evaluate(()=>JSON.parse(localStorage.getItem('matlock-writer:position:new')));
 await page.reload();
 await surface(page,true);
 await expect(root(page)).toBeFocused();
 await expect.poll(()=>page.evaluate(()=>window.getSelection().toString())).toBe(selected);
 await expect.poll(()=>scroll.evaluate((el,expected)=>Math.abs(el.scrollTop-expected),position.visual.scrollTop)).toBeLessThan(12);
 await expect.poll(()=>preview.evaluate((el,expected)=>Math.abs(el.scrollTop-expected),position.previewScrollTop)).toBeLessThan(12);
 await expect(source(page)).toHaveValue(original);
 await page.locator('[data-show-library]').click();
 await page.locator('[data-library-resume-local]').click();
 await surface(page,true);
 await expect.poll(()=>scroll.evaluate((el,expected)=>Math.abs(el.scrollTop-expected),position.visual.scrollTop)).toBeLessThan(12);
 await expect(source(page)).toHaveValue(original);
 expect(writes).toEqual([]);
});

test('Library thumbnails resolve committed covers before deployment and handle missing files',async({page})=>{
 test.setTimeout(60000);
 await page.setViewportSize({width:1440,height:900});
 const writes=await mockWriter(page,false);
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGPcUqHBwMDAxMDAwMDAAAAQpgFY8s+DnAAAAABJRU5ErkJggg==','base64');
 const raw='https://raw.githubusercontent.com/MatlockFT/Matlock/main/';
 // Simulate a committed cover that has not reached Pages, a missing file,
 // and a deployed image. Serve a real PNG so naturalWidth verifies decoding.
 await page.route(fixture.origin+'/'+imagePath,route=>route.fulfill({status:404,body:'not deployed'}));
 await page.route(fixture.origin+'/'+missingImagePath,route=>route.fulfill({status:404,body:'missing'}));
 await page.route(fixture.origin+'/'+publishedImagePath,route=>route.fulfill({contentType:'image/png',body:png}));
 await page.route(raw+imagePath,route=>route.fulfill({contentType:'image/png',body:png}));
 await page.route(url=>url.href.startsWith(raw+missingImagePath),route=>route.fulfill({status:404,body:'missing'}));
 await page.goto(base);
 await expect(app(page)).toHaveAttribute('data-writer-layout-ready','true');
 await page.locator('[data-github-connect]').click();
 const connect=page.locator('[data-connect-dialog]');
 await openDetails(connect.locator('.writer-token-fallback'));
 await connect.locator('[data-github-token]').fill('github_pat_qa_fake');
 await connect.locator('[data-github-authorize]').click();
 await expect(page.locator('[data-github-status]')).toContainText('Connected to MatlockFT/Matlock');
 const cardFor=record=>page.locator('[data-library-path="'+record.path+'"]');
 const draftImage=cardFor(records[0]).locator('.writer-library-thumb img');
 await draftImage.scrollIntoViewIfNeeded();
 await expect.poll(()=>draftImage.evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
 await expect(draftImage).toHaveAttribute('src',raw+imagePath);
 const deployed=cardFor(records[2]).locator('.writer-library-thumb img');
 await deployed.scrollIntoViewIfNeeded();
 await expect.poll(()=>deployed.evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
 await expect(deployed).toHaveAttribute('src','/'+publishedImagePath);
 const missing=cardFor(records[1]).locator('.writer-library-thumb');
 await missing.scrollIntoViewIfNeeded();
 await expect(missing).toHaveText('Image unavailable',{timeout:15000});
 await expect(missing.locator('img')).toHaveCount(0);
 await page.locator('[data-show-media-library]').click();
 const mediaImage=page.locator('[data-media-key]').filter({hasText:'used-image.png'}).locator('.writer-media-preview img');
 await mediaImage.scrollIntoViewIfNeeded();
 await expect.poll(()=>mediaImage.evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
 await expect(mediaImage).toHaveAttribute('src',raw+imagePath);
 expect(writes).toEqual([]);
});
