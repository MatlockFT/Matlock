const {test,expect}=require('./writer-markdown-test.cjs');
const {startWriterFixture}=require('./writer-preview-fixture.cjs');
let fixture;
test.beforeAll(async()=>{fixture=await startWriterFixture();});
test.afterAll(async()=>fixture.close());
test.beforeEach(async({page})=>{
 await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
 await page.goto(fixture.origin+'/write/');await page.click('[data-library-new]');
});
test('resuming a browser draft preserves a custom filename',async({page})=>{
 await page.locator('[data-field="title"]').fill('QA custom filename');
 await page.locator('.writer-meta-advanced > summary').click();
 await page.locator('[data-field="filename"]').fill('2026-10-21-custom-name.md');
 await page.locator('#writer-body').fill('Local content');
 await page.click('[data-show-library]');await page.click('[data-library-resume-local]');
 await expect(page.locator('[data-field="filename"]')).toHaveValue('2026-10-21-custom-name.md');
 await page.reload();
 await expect(page.locator('[data-field="filename"]')).toHaveValue('2026-10-21-custom-name.md');
});
for(const width of [320,390,768,1440])test('readable preview and reachable header at '+width,async({page})=>{
 await page.setViewportSize({width,height:900});
 await page.locator('#writer-body').fill('## Heading\n\n### Subheading\n\nA [source](https://example.com).');
 await expect(page.locator('[data-preview-content] h2')).toBeVisible();
 const colors=await page.locator('[data-preview-content]').evaluate(el=>{
  function luminance(color){const rgb=color.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;}
  const bg=luminance(getComputedStyle(el.closest('[data-preview-frame]')).backgroundColor);
  return [...el.querySelectorAll('h2,h3,a')].map(n=>{const fg=luminance(getComputedStyle(n).color);return (Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05)});
 });
 for(const ratio of colors)expect(ratio).toBeGreaterThanOrEqual(4.5);
 if(width<=700){
  const boxes=await page.locator('.writer-topbar h1,.writer-topbar button:not([hidden])').evaluateAll(nodes=>nodes.filter(n=>n.getBoundingClientRect().width&&getComputedStyle(n).visibility!=='hidden').map(n=>({text:n.textContent,...n.getBoundingClientRect().toJSON()})));
  for(const a of boxes){expect(a.left).toBeGreaterThanOrEqual(0);expect(a.right).toBeLessThanOrEqual(width);for(const b of boxes){if(a===b)continue;expect(Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top))).toBe(0);}}
 }
 await page.screenshot({path:require('path').join(__dirname,'../../test-results','writer-fixed-'+width+'.png'),fullPage:true});
});


test('shared fighter record rules preserve NC and reject incompatible totals',()=>{
 const r=require('../../_writer/fighter-records.js');
 const rows=[
  {event:'UFC 300',result:'W',fightId:'one'},
  {event:'UFC 300',result:'W',fightId:'one'},
  {event:'The Ultimate Fighter 23 Finale',result:'L'},
  {event:'Noche UFC',result:'NC'},
  {event:"Dana White's Contender Series",result:'W'},
  {event:'The Ultimate Fighter: Team A vs. Team B',result:'W'}
 ];
 expect(r.record(rows,new Set(['ufc']))).toBe('1-1-0 (1 NC)');
 expect(r.record([{event:'UFC 300',result:'L',method:'No contest'}])).toBe('0-0-0 (1 NC)');
 expect(r.record([{result:'W'}],new Set(['ufc']))).toBe('');
 expect(r.subtract('12-5-0 (2 NC)','8-3-0 (1 NC)')).toBe('4-2-0 (1 NC)');
 expect(r.subtract('1-0-0','2-0-0')).toBe('');
});
test('all custom stat rows render and existing win-method labels are mapped',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const code=fs.readFileSync(path.join(__dirname,'../../_writer/04-editor-tools.js'),'utf8');
 const extract=(a,b)=>code.slice(code.indexOf('  function '+a+'('),code.indexOf('  function '+b+'('));
 const render=require('../../_writer/comparison-graphics.js')(String).stats;
 const rows=Array.from({length:10},(_,i)=>({label:'Custom stat '+(i+1),a:'1',b:'2'}));
 expect(render({fighterA:'A',fighterB:'B',rows},rows)).toContain('Custom stat 10');
 const applied={};
 const apply=new Function('setComparisonValue','displayComparisonValue',extract('applyCareerComparisonValues','fighterSourceMeta')+'\nreturn applyCareerComparisonValues;')(
   (_c,label,_s,value)=>applied[label]=value,v=>v??'N/A'
 );
 apply(null,'a',{winsByKnockout:5,winsBySubmission:2,decisionWins:3,decisionBreakdownComplete:false,splitDecisionWins:0});
 expect(applied['KO / TKO Wins']).toBe(5);
 expect(applied['Submission Wins']).toBe(2);
 expect(applied['Decision Wins']).toBe(3);
 expect(applied['Split Decision Wins']).toBe('N/A');
});



test('Codec templates preserve existing UFC 335 configurations and upgrade in Writer',async({page})=>{
 const fs=require('node:fs'),path=require('node:path');
 const article=fs.readFileSync(path.join(__dirname,'../../_posts/2026-11-12-ufc-335-oliveira-vs-lopes.md'),'utf8');
 const cards=[...article.matchAll(/<section class="article-html-visual" data-writer-block="(tale|stats|pick)" data-writer-config="([^"]+)">[\s\S]*?<\/section>/g)];
 expect(cards.length).toBe(39);
 const expected=cards.map(match=>({type:match[1],config:JSON.parse(decodeURIComponent(match[2]))}));
 await page.evaluate(({body})=>{
   localStorage.setItem('matlock-writer:new',JSON.stringify({title:'Codec compatibility QA',body,htmlBlocks:[],currentPath:'',currentSha:'',filename:'2026-12-07-codec-qa.md',currentPublished:false,savedAt:Date.now()}));
 },{body:cards.map(m=>m[0]).join('\n\n')});
 await page.reload();
 const preview=page.locator('[data-preview-content]');
 const sections=preview.locator('section[data-writer-block="tale"],section[data-writer-block="stats"],section[data-writer-block="pick"]');
 await expect(sections).toHaveCount(cards.length);
 await expect(preview.locator('.codec-comparison')).toHaveCount(cards.length);
 await expect(preview.locator('.codec-pick')).toHaveCount(13);
 await expect(preview.locator('.fight-compare-sleek,.fight-stats-sleek,.fc-ring,.fc-center-badge,.article-pick-card')).toHaveCount(0);
 expect((await preview.locator('.codec-comparison').allTextContents()).join(' ')).not.toMatch(/&(?:amp;)*#(?:0*39|x0*27);/i);
 const actual=await sections.evaluateAll(nodes=>nodes.map(n=>({type:n.dataset.writerBlock,config:JSON.parse(decodeURIComponent(n.dataset.writerConfig))})));
 expect(actual).toEqual(expected);
 const first=preview.locator('.codec-comparison').first();
 await expect(first.locator('.codec-side-a .codec-name')).toHaveCSS('color','rgb(80, 210, 154)');
 await expect(first.locator('.codec-side-b .codec-name')).toHaveCSS('color','rgb(134, 184, 182)');
 // Explicitly switch the preview on narrow viewports; the source pane is
 // allowed to be the default visible workspace there.
 for(const width of [1440,390,320]){
   await page.setViewportSize({width,height:900});
   await page.locator('[data-view="preview"]').click();
   await expect(first).toBeVisible();
   const metrics=await preview.locator('.codec-comparison').evaluateAll(nodes=>nodes.map(n=>({w:n.clientWidth,scroll:n.scrollWidth,rows:[...n.querySelectorAll('.codec-row')].map(row=>({w:row.clientWidth,scroll:row.scrollWidth}))})));
   for(const card of metrics){expect(card.scroll).toBeLessThanOrEqual(card.w+1);for(const row of card.rows)expect(row.scroll).toBeLessThanOrEqual(row.w+1);}
 }
});

test('Codec decodes legacy display entities safely and renders a static green portrait signal',async({page})=>{
 const factory=require('../../_writer/comparison-graphics.js');
 const escape=value=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
 const codec=factory(escape);
 const image='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="60" height="120" fill="red"/><rect x="60" width="60" height="120" fill="blue"/><circle cx="60" cy="60" r="36" fill="white"/></svg>');
 const config={version:6,a:{name:'O&#39;Brien',image,portrait:{x:63,y:37,zoom:132}},b:{name:'Test Fighter',portrait:{x:50,y:50,zoom:100}},rows:[{label:'Height',a:'5&#39; 7&quot;',b:'6&amp;#39; 1&quot;'}]};
 const pick={fighter:'O&#39;Brien',method:'Decision',round:'Round 3',note:'&lt;script&gt; safe'};
 const section=(type,cfg,markup)=>'<section class="article-html-visual" data-writer-block="'+type+'" data-writer-config="'+encodeURIComponent(JSON.stringify(cfg))+'">\n'+markup+'\n</section>';
 const tale=codec.tale(config,config.rows,[],[]);
 expect(tale).toContain('5&#39; 7&quot;');
 expect(tale).not.toContain('&amp;#39;');
 const legacy=tale.replace('5&#39; 7&quot;','5&amp;#39; 7&quot;');
 const body=section('tale',config,legacy)+'\n\n'+section('pick',pick,'<aside class="article-pick-card">Legacy pick</aside>');
 await page.evaluate(body=>{
   localStorage.setItem('matlock-writer:new',JSON.stringify({title:'Codec signal QA',body,htmlBlocks:[],currentPath:'',currentSha:'',filename:'2026-12-07-codec-signal-qa.md',currentPublished:false,savedAt:Date.now()}));
 },body);
 await page.reload();
 await page.locator('[data-view="preview"]').click();
 const preview=page.locator('[data-preview-content]');
 const card=preview.locator('.codec-tale');
 await expect(card).toBeVisible();
 const row=card.locator('.codec-row').filter({has:page.locator('.codec-metric').filter({hasText:'Height'})});
 await expect(row.locator('.codec-side-a strong')).toHaveText('5\' 7"');
 await expect(row.locator('.codec-side-b strong')).toHaveText('6\' 1"');
 const portrait=card.locator('.codec-portrait[data-portrait-side="a"]');
 const canvas=portrait.locator('canvas.matlock-portrait-canvas');
 await expect(canvas).toHaveAttribute('data-portrait-signal','codec');
 await expect(canvas).toHaveCSS('filter',/grayscale\(1\).*sepia\(1\).*blur\(/);
 await expect(portrait.locator('img')).toHaveCSS('filter',/grayscale\(1\).*sepia\(1\).*blur\(/);
 expect(await portrait.evaluate(el=>getComputedStyle(el,'::before').backgroundImage)).toContain('repeating-linear-gradient');
 expect(await portrait.evaluate(el=>getComputedStyle(el,'::after').backgroundImage)).toContain('data:image/svg+xml');
 const crop=JSON.parse(await canvas.getAttribute('data-portrait-render'));
 expect({x:crop.x,y:crop.y,zoom:crop.zoom}).toEqual(config.a.portrait);
 const selected=preview.locator('.codec-pick');
 await expect(selected.locator('[data-article-pick-fighter]')).toHaveText("O'Brien");
 await expect(selected.locator('.codec-pick-note')).toHaveText('<script> safe');
 await expect(selected.locator('script')).toHaveCount(0);
 const actual=await preview.locator('section[data-writer-block]').evaluateAll(nodes=>nodes.map(node=>JSON.parse(decodeURIComponent(node.dataset.writerConfig))));
 expect(actual).toEqual([config,pick]);
});

test('Codec opponent refresh updates only the shared bounded context',()=>{
 const factory=require('../../_writer/comparison-graphics.js');
 const codec=factory(value=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'));
 const config={a:{name:'A',opponentsRecord:'8-2',opponentsPct:'80%'},b:{name:'B'},rows:[{label:'Age',a:'30',b:'31'}]};
 const section='<section class="article-html-visual" data-writer-block="tale" data-writer-config="'+encodeURIComponent(JSON.stringify(config))+'">'+codec.tale(config,config.rows,[],[])+'</section>';
 const updated={...config,a:{...config.a,opponentsRecord:'9-2',opponentsPct:'82%',opponentQuality:{score:60,recent6:70}}};
 const output=codec.replaceOpponentContext(section,updated);
 expect(output).toContain('9-2');
 expect(output).toContain('Recent 6: 70.0');
 expect(output).not.toContain('fc-opponents');
 const withoutContext=value=>value.replace(/data-writer-config="[^"]*"/,'CONFIG').replace(/<!-- codec-opponent-context:start -->[\s\S]*?<!-- codec-opponent-context:end -->/,'CONTEXT');
 expect(withoutContext(output)).toBe(withoutContext(section));
 expect(JSON.parse(decodeURIComponent(output.match(/data-writer-config="([^"]+)"/)[1]))).toEqual(updated);
});

test('preview headings inside graphics do not change Markdown navigation',async({page})=>{
 const body='## First fight\n\n<section class="article-html-visual"><h2>Fighter A</h2><h2>Fighter B</h2></section>\n\n## Second fight\n\nSecond breakdown.';
 const editor=page.locator('#writer-body');
 await editor.fill(body);
 await expect(page.locator('[data-preview-content] > h2').last()).toHaveText('Second fight');
 await page.locator('[data-preview-content] > h2').last().click();
 await expect.poll(()=>editor.evaluate(el=>el.selectionStart)).toBe(body.indexOf('## Second fight'));
});
test('graphics bank follows article order and hides unreferenced visuals',async({page})=>{
 const editor=page.locator('#writer-body');
 const insert=async label=>{
  await page.click('[data-tool="html"]');
  await page.fill('[data-html-code]','<section class="article-html-visual"><h2>'+label+'</h2></section>');
  await page.click('[data-html-insert]');
 };
 await insert('First graphic');
 await insert('Second graphic');
 await expect(page.locator('[data-html-block-count]')).toHaveText('2');
 const tokens=(await editor.inputValue()).match(/^\[HTML VISUAL · .*? · #[A-Za-z0-9_-]+\]$/gm);
 expect(tokens).toHaveLength(2);
 const ids=tokens.map(token=>token.match(/#([A-Za-z0-9_-]+)\]$/)[1]);
 await editor.fill(tokens[1]+'\n\n'+tokens[0]);
 await page.click('[data-html-block-panel-toggle]');
 await expect(page.locator('[data-html-block-edit]').first()).toHaveAttribute('data-html-block-edit',ids[1]);
 await editor.fill(tokens[0]);
 await expect(page.locator('[data-html-block-count]')).toHaveText('1');
 await expect(page.locator('[data-html-block-edit]').first()).toHaveAttribute('data-html-block-edit',ids[0]);
 await editor.fill(tokens[0]+'\n\n'+tokens[1]);
 await expect(page.locator('[data-html-block-count]')).toHaveText('2');
});


test('fight sections use existing graphics and preserve other article text',async({page})=>{
 const editor=page.locator('#writer-body');
 const initial='Opening.\n\n## A vs. B\n\nFirst breakdown.\n\n---\n\n## C vs. D\n\n### Fight breakdown\n\nSecond breakdown.\n\n## Results\n\nResults text.';
 await editor.fill(initial);
 await page.click('[data-tool="matchups"]');
 const rows=page.locator('[data-matchup-index]');
 await expect(rows).toHaveCount(2);
 await expect(rows.nth(1)).toContainText('C vs. D');
 await rows.nth(1).getByRole('button',{name:'Add Tale of the Tape'}).click();
 await expect(page.locator('[data-tale-a]')).toHaveValue('C');
 await expect(page.locator('[data-tale-b]')).toHaveValue('D');
 await page.locator('[data-tale-dialog] button[value="cancel"]').first().click();
 await expect(editor).toHaveValue(initial);
 await page.click('[data-tool="matchups"]');
 await rows.nth(1).getByRole('button',{name:'Add Pick'}).click();
 await page.fill('[data-pick-fighter]','C');
 await page.click('[data-pick-insert]');
 const after=await editor.inputValue();
 expect(after.slice(0,after.indexOf('## C vs. D'))).toBe(initial.slice(0,initial.indexOf('## C vs. D')));
 expect(after.indexOf('[HTML VISUAL')).toBeGreaterThan(after.indexOf('Second breakdown.'));
 expect(after.indexOf('[HTML VISUAL')).toBeLessThan(after.indexOf('## Results'));
 await page.click('[data-tool="matchups"]');
 await rows.nth(1).getByRole('button',{name:'Edit Pick'}).click();
 await expect(page.locator('[data-pick-fighter]')).toHaveValue('C');
 await page.fill('[data-pick-fighter]','D');
 await page.click('[data-pick-insert]');
 const updated=await editor.inputValue();
 expect(updated.match(/\[HTML VISUAL/g)).toHaveLength(1);
 expect(updated.slice(0,updated.indexOf('## C vs. D'))).toBe(initial.slice(0,initial.indexOf('## C vs. D')));
 expect(updated.endsWith('## Results\n\nResults text.')).toBe(true);
 await page.click('[data-tool="matchups"]');
 await rows.nth(0).getByRole('button',{name:'Edit text'}).click();
 expect(await editor.evaluate(el=>el.selectionStart)).toBe(updated.indexOf('## A vs. B'));
 await expect(editor).toHaveValue(updated);
});
test('matchup section parser ignores fenced headings and nonfight sections',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const code=fs.readFileSync(path.join(__dirname,'../../_writer/04-editor-tools.js'),'utf8');
 const start=code.indexOf('function collectWriterMatchups(');
 const end=code.indexOf('  function nearestMatchupNames(',start);
 const parse=new Function('cleanManagedMatchupHeading','htmlTokenMatch',code.slice(start,end)+'\nreturn {collectWriterMatchups,writerMatchupInsertionPoint};')(
   value=>String(value).replace(/\*/g,'').trim(),
   line=>String(line).match(/^\[HTML VISUAL · .*? · #([A-Za-z0-9_-]+)\]$/)
 );
 const source='## **A vs. B**\n\n[HTML VISUAL · Tale · #t1]\n### Breakdown\n\`\`\`md\n## Fake vs. Fake\n\`\`\`\n\n---\n\n## C versus D\nText\n## Results\n[HTML VISUAL · Pick · #outside]';
 const fights=parse.collectWriterMatchups(source,id=>id==='t1'?'tale':'pick');
 expect(fights.map(f=>f.title)).toEqual(['A vs. B','C versus D']);
 expect(fights[0].blocks).toHaveLength(1);
 expect(fights[1].blocks).toHaveLength(0);
 expect(source.slice(parse.writerMatchupInsertionPoint(source,fights[0],'pick')).trimStart()).toMatch(/^---/);
 expect(parse.writerMatchupInsertionPoint(source,fights[0],'stats')).toBe(fights[0].blocks[0].end);
});


test('failed local recovery blocks library, media and browser-back navigation',async({page})=>{
 const editor=page.locator('#writer-body');
 await page.fill('[data-field="title"]','Recovery QA');
 await editor.fill('Only unsaved copy.');
 await page.evaluate(()=>{
   const original=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){
     if(key==='matlock-writer:new')throw new DOMException('QA quota','QuotaExceededError');
     return original.call(this,key,value);
   };
 });
 await page.click('[data-show-library]');
 await expect(page.locator('[data-editor-view]')).toBeVisible();
 await expect(page.locator('[data-local-status]')).toContainText('Local autosave unavailable');
 await expect(editor).toHaveValue('Only unsaved copy.');
 await page.click('[data-show-media-library]');
 await expect(page.locator('[data-editor-view]')).toBeVisible();
 await page.evaluate(()=>history.back());
 await expect.poll(()=>new URL(page.url()).searchParams.get('new')).toBe('1');
 await expect(page.locator('[data-editor-view]')).toBeVisible();
 await expect(editor).toHaveValue('Only unsaved copy.');
});
test('preview table cell edit is recoverable when leaving immediately',async({page})=>{
 const editor=page.locator('#writer-body');
 await editor.fill('| Stat | A | B |\n| --- | --- | --- |\n| Reach | 72 | 70 |');
 await page.locator('[data-preview-content] .writer-preview-table-shell').hover();
 await page.click('[data-preview-table-edit]');
 const cell=page.locator('[data-preview-content] table tbody td').nth(1);
 await cell.evaluate(el=>{
   el.textContent='74';
   el.dispatchEvent(new Event('input',{bubbles:true}));
   document.querySelector('[data-show-library]').click();
 });
 await expect(page.locator('[data-library-resume-local]')).toBeVisible();
 await page.click('[data-library-resume-local]');
 await expect(editor).toHaveValue(/\| Reach \| 74 \| 70 \|/);
});
test('generic graphic edit is saved before immediate navigation',async({page})=>{
 await page.fill('[data-field="title"]','Visual recovery QA');
 await page.click('[data-tool="html"]');
 await page.fill('[data-html-code]','<section class="article-html-visual"><h2>Original graphic</h2></section>');
 await page.click('[data-html-insert]');
 await page.locator('[data-preview-content] .writer-preview-html-shell').hover();
 await page.click('[data-preview-html-visual-edit]');
 await page.locator('[data-preview-content] section[data-writer-html-block-id] h2').evaluate(el=>{
   el.textContent='Updated graphic';
   el.dispatchEvent(new Event('input',{bubbles:true}));
   document.querySelector('[data-show-library]').click();
 });
 await page.click('[data-library-resume-local]');
 await expect(page.locator('[data-preview-content] section[data-writer-html-block-id] h2')).toHaveText('Updated graphic');
});


test('structured graphic edits preserve blank lines and untouched historical fight metadata',async({page})=>{
 const fs=require('node:fs'),path=require('node:path');
 const article=fs.readFileSync(path.join(__dirname,'../../_posts/2026-11-12-ufc-335-oliveira-vs-lopes.md'),'utf8');
 const sample=article.match(/<section class="article-html-visual" data-writer-block="tale" data-writer-config="[^"]+">[\s\S]*?<\/section>/)?.[0];
 expect(sample).toBeTruthy();
 const original=JSON.parse(decodeURIComponent(sample.match(/data-writer-config="([^"]+)"/)[1]));
 expect(original.a.recent[0].time).toBeTruthy();
 await page.evaluate(body=>{
   localStorage.setItem('matlock-writer:new',JSON.stringify({title:'Tale metadata QA',body,htmlBlocks:[],currentPath:'',currentSha:'',filename:'2026-12-07-tale-metadata-qa.md',currentPublished:false,savedAt:Date.now()}));
 },'Opening paragraph.\n\n'+sample+'\n\nClosing paragraph.\n');
 await page.reload();
 const body=page.locator('#writer-body');
 const before=await body.inputValue();
 await page.locator('[data-html-block-panel-toggle]').click();
 await page.locator('[data-html-block-edit]').click();
 const dialog=page.locator('[data-tale-dialog]');
 await expect(dialog).toBeVisible();
 await dialog.locator('[data-tale-row-list] .writer-comparison-row:first-child [data-structured-a]').fill('38-11-0 (1 NC)');
 await dialog.locator('[data-tale-insert]').click();
 await expect(dialog).toBeHidden();
 const expected=JSON.parse(JSON.stringify(original));
 expected.rows[0].a='38-11-0 (1 NC)';
 const actual=await page.locator('[data-preview-content] section[data-writer-block="tale"]').evaluate(el=>JSON.parse(decodeURIComponent(el.dataset.writerConfig)));
 expect(actual).toEqual(expected);
 const expectedBody=before.replace(/^\[HTML VISUAL · .*? · #([A-Za-z0-9_-]+)\](?=[ \t]*\r?$)/m,
   (_token,id)=>'[HTML VISUAL · '+original.a.name+' vs. '+original.b.name+' · #'+id+']');
 expect(before).toBe(expectedBody);
 expect(await body.inputValue()).toBe(expectedBody);
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('matlock-writer:new')||'null')?.htmlBlocks?.[0]?.code||'')).toContain(encodeURIComponent('38-11-0 (1 NC)'));
 await page.reload();
 expect(await body.inputValue()).toBe(expectedBody);
 const recovered=await page.locator('[data-preview-content] section[data-writer-block="tale"]').evaluate(el=>JSON.parse(decodeURIComponent(el.dataset.writerConfig)));
 expect(recovered).toEqual(expected);
});


test('editing a graphic then inserting another never replaces the selected visual', async({page})=>{
 const fs=require('node:fs'),path=require('node:path');
 const article=fs.readFileSync(path.join(__dirname,'../../_posts/2026-11-12-ufc-335-oliveira-vs-lopes.md'),'utf8');
 const sample=article.match(/<section class="article-html-visual" data-writer-block="tale" data-writer-config="[^"]+">[\s\S]*?<\/section>/)?.[0];
 expect(sample).toBeTruthy();
 await page.evaluate(body=>localStorage.setItem('matlock-writer:new',JSON.stringify({
  title:'Graphic insertion QA',body:'Opening.\n\n'+body+'\n\nClosing.\n',htmlBlocks:[],currentPath:'',currentSha:'',filename:'2026-12-07-insertion-qa.md',currentPublished:false,savedAt:Date.now()
 })),sample);
 await page.reload();
 const editor=page.locator('#writer-body');
 const before=await editor.inputValue();
 const token=before.match(/^\[HTML VISUAL · .*? · #[A-Za-z0-9_-]+\]$/m)[0];
 const id=token.match(/#([A-Za-z0-9_-]+)\]$/)[1];
 const original=page.locator('[data-preview-content] section[data-writer-block="tale"][data-writer-html-block-id="'+id+'"]');
 await expect(original).toBeVisible();
 await page.locator('[data-html-block-panel-toggle]').click();
 await page.locator('[data-html-block-edit="'+id+'"]').click();
 const dialog=page.locator('[data-tale-dialog]');
 await expect(dialog).toBeVisible();
 await dialog.locator('[data-tale-division="a"]').fill('Regression division');
 // Model the exact stale source selection at dialog commit. The browser
 // may restore an unrelated saved caret after a reload, so test the
 // precondition and synchronous mutation rather than assuming focus state.
 const commitSelection=await editor.evaluate((el,token)=>{
  const at=el.value.indexOf(token);
  el.setSelectionRange(at,at+token.length);
  const before=[el.selectionStart,el.selectionEnd];
  document.querySelector('[data-tale-insert]').click();
  return {before,after:[el.selectionStart,el.selectionEnd],at};
 },token);
 expect(commitSelection.before).toEqual([commitSelection.at,commitSelection.at+token.length]);
 expect(commitSelection.after[0]).toBe(commitSelection.after[1]);
 // Dialog dismissal may restore an earlier safe caret (including offset 0).
 // Require a collapsed selection outside the graphic, not a particular offset.
 expect(commitSelection.after[0] < commitSelection.at || commitSelection.after[0] > commitSelection.at+token.length).toBe(true);
 await expect(dialog).toBeHidden();
 const edited=await original.getAttribute('data-writer-config');
 expect(decodeURIComponent(edited)).toContain('Regression division');
 expect(await editor.inputValue()).toBe(before);
 const selection=await editor.evaluate(el=>({start:el.selectionStart,end:el.selectionEnd}));
 expect(selection.start).toBe(selection.end);
 expect(selection.start < before.indexOf(token) || selection.start > before.indexOf(token)+token.length).toBe(true);
 // Explicitly select the token again to verify that toolbar insertion is
 // safe even when the user has intentionally selected an existing graphic.
 await editor.evaluate((el,token)=>{el.focus();const at=el.value.indexOf(token);el.setSelectionRange(at,at+token.length)},token);
 await page.locator('[data-tool="html"]').click();
 await expect(page.locator('[data-html-dialog-title]')).toHaveText('Insert HTML visual');
 await page.locator('[data-html-label]').fill('New independent graphic');
 await page.locator('[data-html-code]').fill('<div>Independent graphic content.</div>');
 await editor.evaluate((el,token)=>{
  const at=el.value.indexOf(token);
  el.setSelectionRange(at,at+token.length);
  document.querySelector('[data-html-insert]').click();
 },token);
 await expect(original).toHaveAttribute('data-writer-config',edited);
 await expect(page.locator('[data-preview-content]')).toContainText('Independent graphic content.');
 const after=await editor.inputValue();
 expect(after.match(/^\[HTML VISUAL · .*? · #[A-Za-z0-9_-]+\]$/gm)).toHaveLength(2);
 expect(after).toContain(token);
 expect(after).toContain('Opening.');
 expect(after).toContain('Closing.');
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('matlock-writer:new')).body)).toBe(after);
 await page.reload();
 await expect(original).toHaveAttribute('data-writer-config',edited);
 await expect(editor).toHaveValue(after);
});
