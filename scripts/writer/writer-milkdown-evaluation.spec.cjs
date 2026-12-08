// Read-only evaluation. No accounts, publishing or article writes.
const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const { build } = require('esbuild');
const { gzipSync, brotliCompressSync } = require('node:zlib');
const root = path.resolve(__dirname, '../..');
const sourcePath = '_posts/2026-11-12-ufc-335-oliveira-vs-lopes.md';
const article = fs.readFileSync(path.join(root, sourcePath), 'utf8').replace(/\r\n?/g, '\n');
const frontmatter = article.match(/^---\n[\s\S]*?\n---\n?/);
if (!frontmatter) throw new Error('UFC 335 frontmatter missing');
const body = article.slice(frontmatter[0].length);
const sectionPattern = /<section\b[\s\S]*?<\/section>/gi;
const sections = [...body.matchAll(sectionPattern)].map(m => m[0]);
const metadata = code => {
  const type = code.match(/data-writer-block="([^"]+)"/)?.[1];
  const raw = code.match(/data-writer-config="([^"]+)"/)?.[1];
  if (!type || !raw) throw new Error('Missing Writer graphic configuration');
  return { type, config: JSON.parse(decodeURIComponent(raw)) };
};
// Reuse the live Writer token/label grammar. The fence exists only in memory.
const core = fs.readFileSync(path.join(root, '_writer/00-core.js'), 'utf8');
const start = core.indexOf('  function cleanHtmlLabel(');
const end = core.indexOf('  function expandHtmlBlocks(', start);
if (start < 0 || end < 0) throw new Error('Writer token helpers not found');
const { inferHtmlLabel, htmlBlockToken } = new Function(core.slice(start, end) + '\nreturn {inferHtmlLabel,htmlBlockToken};')();
const blocks = new Map();
let blockIndex = 0;
const markerLang = 'matlock-writer-graphic';
const fence = String.fromCharCode(96).repeat(3);
const tokenRegex = /^\[HTML VISUAL · .*? · #([A-Za-z0-9_-]+)\]$/;
const protectedBody = body.replace(sectionPattern, code => {
  const id = 'probe-' + (++blockIndex);
  const token = htmlBlockToken({ id, label: inferHtmlLabel(code) });
  blocks.set(id, { code, token });
  return fence + markerLang + '\n' + token + '\n' + fence;
});
function restore(markdown) {
  const restoredIds = [];
  const restored = markdown.replace(/^(\x60{3,}|~{3,})matlock-writer-graphic[ \t]*\n([^\n]+)\n\1[ \t]*(?=\n|$)/gm, (whole, delimiter, token) => {
    const id = token.match(tokenRegex)?.[1];
    const block = blocks.get(id);
    if (!block || token !== block.token || restoredIds.includes(id)) throw new Error('Missing, corrupted or repeated visual token: ' + token);
    restoredIds.push(id);
    return block.code;
  });
  if (restoredIds.length !== blocks.size) throw new Error('Export lost graphics: ' + restoredIds.length + '/' + blocks.size);
  if (restored.includes(markerLang)) throw new Error('Leaked experimental graphic syntax');
  return { restored, ids: restoredIds };
}
const typeCounts = values => values.reduce((counts, value) => {
  const key = metadata(value).type; counts[key] = (counts[key] || 0) + 1; return counts;
}, {});
const firstParagraph = body.trimStart().split('\n\n')[0];
const editText = ' WRITER EVALUATION ONLY';
const initialIds = [...blocks.keys()];
const exactSections = markdown => [...markdown.matchAll(sectionPattern)].map(m => m[0]);
const proseOnly = markdown => markdown.replace(sectionPattern, '[GRAPHIC]');
const originalHeadings = [...body.matchAll(/^##\s+(.+)$/gm)].map(m => m[1]);
let bundle, themeCss;
const graphicSources = () => [...blocks.entries()].map(([id, block]) => [id, block.code]);
test.beforeAll(async () => {
  const result = await build({
    entryPoints: [path.join(__dirname, 'writer-milkdown-prototype.mjs')],
    bundle: true, minify: true, write: false, platform: 'browser', format: 'iife', target: 'es2022',
    outdir: path.join(root, 'test-results', 'crepe-bundle'),
    loader: { '.woff': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl', '.eot': 'dataurl', '.svg': 'dataurl', '.png': 'dataurl' },
    logLevel: 'warning'
  });
  bundle = result.outputFiles.find(file => file.path.endsWith('.js')).text;
  themeCss = result.outputFiles.filter(file => file.path.endsWith('.css')).map(file => file.text).join('\n');
  console.log('CREPE_BUNDLE ' + JSON.stringify({ javascriptBytes: Buffer.byteLength(bundle), cssBytes: Buffer.byteLength(themeCss), javascriptGzipBytes: gzipSync(bundle).length, cssGzipBytes: gzipSync(themeCss).length, javascriptBrotliBytes: brotliCompressSync(bundle).length, cssBrotliBytes: brotliCompressSync(themeCss).length }));
});
test.beforeEach(async ({ page }) => {
  await page.route('**/*', route => route.abort());
  await page.setContent('<!doctype html><html><body><main style="max-width:900px;margin:0 auto"><div id="editor"></div></main></body></html>');
  await page.addStyleTag({ content: themeCss });
  await page.addStyleTag({ content: fs.readFileSync(path.join(root, 'assets/post-v3.css'), 'utf8') });
  await page.addStyleTag({ content: '.writer-evaluation-graphic{margin:8px 0;min-width:0}.writer-evaluation-graphic-label{display:block;font:12px Arial;color:#777;padding:4px 0}.writer-evaluation-graphic>.post-body{min-width:0;max-width:100%}' });
  await page.addScriptTag({ content: bundle });
});
test('native Crepe source preservation of the existing article', async ({ page }) => {
  test.setTimeout(120000);
  expect(sections).toHaveLength(39);
  expect(typeCounts(sections)).toEqual({ tale: 13, stats: 13, pick: 13 });
  expect(originalHeadings).toHaveLength(13);
  const report = { mode: 'native', originalGraphics: sections.length };
  try {
    Object.assign(report, await page.evaluate(async markdown => {
      const api = window.writerMilkdownEvaluation;
      const status = await api.mount(markdown, false);
      return { ...status, headings: api.snapshot().headings.length, initial: api.markdown(), serialized: api.normalized() };
    }, body));
    report.initialExact = report.initial === body;
    report.serializedExact = report.serialized === body;
    report.initialGraphics = exactSections(report.initial).length;
    report.serializedGraphics = exactSections(report.serialized).length;
    report.serializedGraphicsExact = JSON.stringify(exactSections(report.serialized)) === JSON.stringify(sections);
    delete report.initial; delete report.serialized;
    await page.evaluate(() => window.writerMilkdownEvaluation.selectFirstParagraphEnd());
    await page.keyboard.insertText(editText);
    const edited = await page.evaluate(() => window.writerMilkdownEvaluation.markdown());
    report.editedGraphics = exactSections(edited).length;
    report.editedGraphicsExact = JSON.stringify(exactSections(edited)) === JSON.stringify(sections);
    report.editedOnlyIntendedText = edited === body.replace(firstParagraph, firstParagraph + editText);
  } catch (error) {
    report.error = String(error.message || error);
    delete report.initial; delete report.serialized;
  }
  console.log('CREPE_NATIVE ' + JSON.stringify(report));
  expect(report.error).toBeUndefined();
  expect(report.preserveSourceEnabled).toBe(true);
  expect(report.headings).toBe(13);
  expect(report.initialExact).toBe(true);
  expect(report.editedGraphicsExact).toBe(true);
  expect(report.editedOnlyIntendedText).toBe(true);
});
test('protected graphics: load, edit prose, reorder and export all 39 without source or configuration loss', async ({ page }) => {
  test.setTimeout(120000);
  expect(restore(protectedBody).restored).toBe(body);
  const status = await page.evaluate(async ({ markdown, sources }) => window.writerMilkdownEvaluation.mount(markdown, true, sources), { markdown: protectedBody, sources: graphicSources() });
  expect(status.preserveSourceEnabled).toBe(true);
  const initial = await page.evaluate(() => ({
    markdown: window.writerMilkdownEvaluation.markdown(),
    snapshot: window.writerMilkdownEvaluation.snapshot()
  }));
  const initialExport = restore(initial.markdown);
  expect(initial.snapshot.tokens).toHaveLength(39);
  expect(initial.snapshot.headings.filter(h => originalHeadings.includes(h))).toHaveLength(13);
  await expect(page.locator('[data-writer-evaluation-graphic]')).toHaveCount(39);
  await expect(page.locator('[data-writer-evaluation-graphic] section[data-writer-block="tale"]')).toHaveCount(13);
  await expect(page.locator('[data-writer-evaluation-graphic] section[data-writer-block="stats"]')).toHaveCount(13);
  await expect(page.locator('[data-writer-evaluation-graphic] section[data-writer-block="pick"]')).toHaveCount(13);
  await expect(page.locator('[data-writer-evaluation-graphic] .codec-tale')).toHaveCount(13);
  await expect(page.locator('[data-writer-evaluation-graphic] .codec-stats')).toHaveCount(13);
  await expect(page.locator('[data-writer-evaluation-graphic] .codec-pick')).toHaveCount(13);
  await expect(page.locator('[data-writer-evaluation-graphic] .article-pick-card')).toHaveCount(0);
  expect((await page.locator('[data-writer-evaluation-graphic] .codec-comparison').allTextContents()).join(' ')).not.toMatch(/&(?:amp;)*#(?:0*39|x0*27);/i);
  await expect(page.locator('[data-writer-evaluation-graphic] .fight-compare-sleek,[data-writer-evaluation-graphic] .fight-stats-sleek')).toHaveCount(0);
  // Compare two distinct contracts: the saved HTML must be byte-for-byte
  // identical, and the preview must match the browser's interpretation of it.
  // A legacy URI-encoded config may contain an HTML entity such as &#39;
  // literally in its attribute. Parsing the HTML decodes that entity before
  // decodeURIComponent; the raw-source regex intentionally does not.
  const browserMetadata = await page.evaluate(codes => codes.map(code => {
    const template = document.createElement('template');
    template.innerHTML = code;
    const section = template.content.querySelector('section[data-writer-block]');
    if (!section?.dataset.writerConfig) throw new Error('Original source has no readable config');
    return [section.dataset.writerBlock, JSON.parse(decodeURIComponent(section.dataset.writerConfig))];
  }), sections);
  const rawMetadata = sections.map(code => { const m = metadata(code); return [m.type, m.config]; });
  const entityDecoded = browserMetadata.flatMap((item, index) =>
    JSON.stringify(item) === JSON.stringify(rawMetadata[index]) ? [] : [initialIds[index]]);
  console.log('CREPE_HTML_ATTRIBUTE ' + JSON.stringify({ graphics: sections.length, entityDecoded }));
  const renderedMetadata = () => page.locator('[data-writer-evaluation-graphic] section[data-writer-block]').evaluateAll(nodes =>
    nodes.map(node => [node.dataset.writerBlock, JSON.parse(decodeURIComponent(node.dataset.writerConfig))]));
  expect(await renderedMetadata()).toEqual(browserMetadata);
  expect(initialExport.ids).toEqual(initialIds);
  expect(exactSections(initialExport.restored)).toEqual(sections);
  expect(initialExport.restored).toBe(body);
  expect(await page.evaluate(() => window.writerMilkdownEvaluation.exportBody())).toBe(body);
  await page.screenshot({ path: path.join(root, 'test-results', 'crepe-ufc335.png') });
  await page.evaluate(() => window.writerMilkdownEvaluation.selectFirstParagraphEnd());
  await page.keyboard.insertText(editText);
  const edited = restore(await page.evaluate(() => window.writerMilkdownEvaluation.markdown()));
  expect(edited.ids).toEqual(initialIds);
  expect(exactSections(edited.restored)).toEqual(sections);
  expect(await renderedMetadata()).toEqual(browserMetadata);
  expect(edited.restored).toContain(firstParagraph + editText);
  expect(await page.evaluate(() => window.writerMilkdownEvaluation.exportBody())).toBe(edited.restored);
  await page.evaluate(() => window.writerMilkdownEvaluation.rotateGraphics());
  const moved = restore(await page.evaluate(() => window.writerMilkdownEvaluation.markdown()));
  expect(await page.evaluate(() => window.writerMilkdownEvaluation.exportBody())).toBe(moved.restored);
  const rotatedIds = initialIds.slice(1).concat(initialIds[0]);
  expect(moved.ids).toEqual(rotatedIds);
  expect(exactSections(moved.restored)).toEqual(rotatedIds.map(id => blocks.get(id).code));
  expect(exactSections(moved.restored).map(metadata)).toEqual(rotatedIds.map(id => metadata(blocks.get(id).code)));
  const rotatedTokens = rotatedIds.map(id => blocks.get(id).token);
  const dom = await page.evaluate(() => window.writerMilkdownEvaluation.domState());
  console.log('CREPE_DOM_MOVE ' + JSON.stringify({ globalCount: dom.allTokens.length, directCount: dom.directTokens.length, modelCount: dom.model.length, stray: dom.stray, unmatched: dom.model.filter(n => !n.matchingDom) }));
  expect(dom.model.map(n => n.token)).toEqual(rotatedTokens);
  expect(dom.model.every(n => n.matchingDom)).toBe(true);
  expect(dom.directTokens).toEqual(rotatedTokens);
  expect(dom.allTokens).toEqual(rotatedTokens);
  expect(await renderedMetadata()).toEqual(browserMetadata.slice(1).concat(browserMetadata[0]));
  const expectedEdited = body.replace(firstParagraph, firstParagraph + editText);
  let i = 0;
  const expectedMoved = expectedEdited.replace(sectionPattern, () => blocks.get(rotatedIds[i++]).code);
  const report = {
    mode: 'protected', ...status, visibleGraphics: initial.snapshot.tokens.length,
    initialExact: initialExport.restored === body, editedOnlyIntendedText: edited.restored === expectedEdited,
    reorderedOnlyIntendedGraphics: moved.restored === expectedMoved,
    proseUnchangedAfterMove: proseOnly(moved.restored) === proseOnly(expectedEdited),
    configurationsPreserved: true,
    browserAttributeCompatibility: true,
    entityDecodedGraphics: entityDecoded.length,
    frontmatterPreserved: frontmatter[0] + initialExport.restored === article
  };
  console.log('CREPE_PROTECTED ' + JSON.stringify(report));
  expect(report.initialExact, 'unmodified article body must be byte-for-byte identical').toBe(true);
  expect(report.editedOnlyIntendedText, 'only the intentional text edit may change source').toBe(true);
  expect(report.reorderedOnlyIntendedGraphics, 'only graphic positions and intentional edit may change source').toBe(true);
  expect(report.frontmatterPreserved).toBe(true);
  expect(report.proseUnchangedAfterMove).toBe(true);
});
test('links, emphasis, tables and literal HTML survive export after editing', async ({ page }) => {
  const fixture = 'First paragraph.\n\n## Example\n\n**Bold** and *italic* with [a link](https://example.com/source).\n\n| Stat | A | B |\n| --- | ---: | ---: |\n| Reach | 72 | 70 |\n\n> Quote\n\n<figure class="article-inline-video"><video controls src="/test.mp4"></video></figure>\n';
  await page.evaluate(async markdown => window.writerMilkdownEvaluation.mount(markdown, true), fixture);
  await page.evaluate(() => window.writerMilkdownEvaluation.selectFirstParagraphEnd());
  await page.keyboard.insertText(editText);
  const output = await page.evaluate(() => window.writerMilkdownEvaluation.markdown());
  const expected = fixture.replace('First paragraph.', 'First paragraph.' + editText);
  console.log('CREPE_FORMAT ' + JSON.stringify({ exact: output === expected, link: output.includes('https://example.com/source'), table: output.includes('Reach'), literalHtml: output.includes('<figure class="article-inline-video">') }));
  expect(output, 'unaltered markup must round-trip with a real prose edit').toBe(expected);
});


test('real Crepe text edits, undo, and listener output retain original source', async ({ page }) => {
  const fixture = '\nFirst paragraph.\n\n## Heading\n\n* Unchanged list\n* Second item\n\n**Bold** and _italic_.\n';
  const status = await page.evaluate(async markdown => window.writerMilkdownEvaluation.mount(markdown, false), fixture);
  expect(status.preserveSourceEnabled).toBe(true);
  expect(await page.evaluate(() => window.writerMilkdownEvaluation.markdown())).toBe(fixture);
  await page.evaluate(() => window.writerMilkdownEvaluation.selectFirstParagraphEnd());
  const started = Date.now();
  await page.keyboard.insertText(editText);
  const expected = fixture.replace('First paragraph.', 'First paragraph.' + editText);
  await expect.poll(() => page.evaluate(() => window.writerMilkdownEvaluation.markdown())).toBe(expected);
  await expect.poll(() => page.evaluate(() => window.writerMilkdownEvaluation.listenerState().lastUpdate)).toBe(expected);
  console.log('CREPE_EDIT ' + JSON.stringify({ mountMs: status.mountMs, editAndListenerMs: Date.now() - started }));
  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(() => window.writerMilkdownEvaluation.markdown())).toBe(fixture);
});

test('canonical Codec Tale, Stats and Pick renderers each edit one graphic and support undo', async ({ page }) => {
  const toolsSource = fs.readFileSync(path.join(root, '_writer/04-editor-tools.js'), 'utf8');
  const cut = (source, name, next) => {
    const a = source.indexOf('function ' + name + '(');
    const b = source.indexOf('function ' + next + '(', a);
    if (a < 0 || b < a) throw new Error('Missing canonical Writer renderer ' + name);
    return source.slice(a, b);
  };
  const factory = require('../../_writer/comparison-graphics.js');
  const labelsStart = toolsSource.indexOf('  const taleDefaultRowLabels');
  const labelsEnd = toolsSource.indexOf('  const taleDefaultRows', labelsStart);
  if (labelsStart < 0 || labelsEnd < 0) throw new Error('Missing canonical comparison labels');
  const render = new Function('createWriterComparisonGraphics',
    toolsSource.slice(labelsStart, labelsEnd) +
    cut(core, 'escapeHtml', 'scalar') +
    cut(toolsSource, 'encodedStructuredConfig', 'updateTalePortraitConfig') +
    cut(toolsSource, 'pipeRows', 'recentPromotion') +
    cut(toolsSource, 'recentDisplayDetail', 'comparisonRowElement') +
    cut(toolsSource, 'structuredSection', 'saveStructuredBlock') +
    '\nreturn {tale:buildTaleVisual,stats:buildStatsVisual,pick:buildPickVisual};'
  )(factory);
  // Run each real renderer independently, so each comparison uses the
  // original article and an unmodified copy of the existing token map.
  for (const type of ['tale','stats','pick']) {
    const [id, originalBlock] = [...blocks].find(([,block]) => metadata(block.code).type === type);
    const config = metadata(originalBlock.code).config;
    if (type === 'pick') config.note = 'CREPE EVALUATION ONLY';
    else {
      config.rows = config.rows.map((row,index) => index === 0 ? {...row,a:'CREPE EVALUATION ONLY'} : row);
    }
    const changedCode = render[type](config);
    expect(metadata(changedCode).config).toEqual(config);
    const changedToken = htmlBlockToken({ id, label: inferHtmlLabel(changedCode) });
    await page.evaluate(async ({ markdown, sources }) => window.writerMilkdownEvaluation.mount(markdown, true, sources), { markdown: protectedBody, sources: graphicSources() });
    await page.evaluate(({id,token,code}) => window.writerMilkdownEvaluation.updateGraphic(id,token,code), {id,token:changedToken,code:changedCode});
    blocks.set(id, { code: changedCode, token: changedToken });
    try {
      const state = await page.evaluate(() => ({ markdown: window.writerMilkdownEvaluation.markdown(), snapshot: window.writerMilkdownEvaluation.snapshot() }));
      const updated = restore(state.markdown);
      expect(updated.ids).toEqual(initialIds);
      expect(exactSections(updated.restored)).toEqual(sections.map(code => code === originalBlock.code ? changedCode : code));
      expect(updated.restored).toBe(body.replace(originalBlock.code, changedCode));
      // Export is derived from current document revisions, independently of
      // the test-side oracle map. Graphic-only edits must trigger recovery.
      expect(await page.evaluate(() => window.writerMilkdownEvaluation.exportBody())).toBe(updated.restored);
      await expect.poll(() => page.evaluate(() => window.writerMilkdownEvaluation.listenerState().lastExport)).toBe(updated.restored);
      expect(state.snapshot.activeSources).toEqual(graphicSources());
      await expect(page.locator('[data-writer-evaluation-graphic]').filter({hasText:'CREPE EVALUATION ONLY'})).toHaveCount(1);
    } finally {
      blocks.set(id, originalBlock);
    }
    // History must restore both the original token order and graphic payload,
    // not just the visual node attributes.
    await page.locator('.ProseMirror').focus();
    await page.keyboard.press('Control+z');
    await expect.poll(() => page.evaluate(() => window.writerMilkdownEvaluation.snapshot().activeSources)).toEqual(graphicSources());
    expect(restore(await page.evaluate(() => window.writerMilkdownEvaluation.markdown())).restored).toBe(body);
    expect(await page.evaluate(() => window.writerMilkdownEvaluation.exportBody())).toBe(body);
    await expect.poll(() => page.evaluate(() => window.writerMilkdownEvaluation.listenerState().lastExport)).toBe(body);
    await expect(page.locator('[data-writer-evaluation-graphic]').filter({hasText:'CREPE EVALUATION ONLY'})).toHaveCount(0);
    console.log('CREPE_GRAPHIC_EDIT ' + JSON.stringify({type,exact:true,retainedGraphics:39,undo:true}));
  }
});
