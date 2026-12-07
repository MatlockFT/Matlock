const {test,expect}=require('@playwright/test');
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
 const render=new Function('normalizeComparisonRows','statsDefaultRowLabels','escapeHtml','metaRankMarkup','structuredSection',extract('buildStatsVisual','recentFormMarkup')+'\nreturn buildStatsVisual;')(
   rows=>rows,[],String,()=>'',(_type,_cfg,html)=>html
 );
 const rows=Array.from({length:10},(_,i)=>({label:'Custom stat '+(i+1),a:'1',b:'2'}));
 expect(render({fighterA:'A',fighterB:'B',rows})).toContain('Custom stat 10');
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
