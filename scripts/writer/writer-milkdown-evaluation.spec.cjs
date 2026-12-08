// Read-only evaluation. No accounts, publishing or article writes.
const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const { build } = require('esbuild');
const { gzipSync, brotliCompressSync } = require('node:zlib');
const { startWriterFixture } = require('./writer-preview-fixture.cjs');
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
let hostFixture;
test.afterAll(async () => { if (hostFixture) await hostFixture.close(); });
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
  // The final entry is itself [type, config]. Passing it directly to
  // concat flattened those two elements, falsely reporting a duplicate card.
  const rotatedMetadata = [...browserMetadata.slice(1), browserMetadata[0]];
  expect(rotatedMetadata).toHaveLength(39);
  expect(await renderedMetadata()).toEqual(rotatedMetadata);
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
  if (!report.reorderedOnlyIntendedGraphics) {
    const actual = proseOnly(moved.restored);
    const expected = proseOnly(expectedMoved);
    let offset = 0;
    while (offset < Math.min(actual.length,expected.length) && actual[offset] === expected[offset]) offset++;
    console.log('CREPE_MOVE_DIFF ' + JSON.stringify({offset,actualLength:actual.length,expectedLength:expected.length,actual:actual.slice(Math.max(0,offset-70),offset+100),expected:expected.slice(Math.max(0,offset-70),offset+100)}));
  }
  console.log('CREPE_PROTECTED ' + JSON.stringify(report));
  expect(report.initialExact, 'unmodified article body must be byte-for-byte identical').toBe(true);
  expect(report.editedOnlyIntendedText, 'only the intentional text edit may change source').toBe(true);
  expect(report.reorderedOnlyIntendedGraphics, 'only graphic positions and intentional edit may change source').toBe(true);
  expect(report.frontmatterPreserved).toBe(true);
  expect(report.proseUnchangedAfterMove).toBe(true);
  // Undo the rotation, not the preceding prose edit. Check its full source,
  // not merely the 39 IDs. A redo must use the exact moved source again.
  await page.locator('.ProseMirror').focus();
  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(() => window.writerMilkdownEvaluation.exportBody())).toBe(expectedEdited);
  await page.keyboard.press('Control+Shift+z');
  await expect.poll(() => page.evaluate(() => window.writerMilkdownEvaluation.exportBody())).toBe(expectedMoved);
  console.log('CREPE_BULK_HISTORY ' + JSON.stringify({ undoExact:true, redoExact:true }));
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


test('native browser drag moves a protected graphic and undo restores exact source', async ({page}) => {
  const chosen = [...blocks].filter(([,item]) => metadata(item.code).type === 'pick').slice(0,2);
  expect(chosen).toHaveLength(2);
  const [[aId,a],[bId,b]] = chosen;
  const tokenFence = token => fence + markerLang + '\n' + token + '\n' + fence;
  const fixture = 'Drag test.\n\n' + tokenFence(a.token) + '\n\n' + tokenFence(b.token) + '\n\nEnding paragraph.\n';
  await page.evaluate(async ({markdown,sources}) => window.writerMilkdownEvaluation.mount(markdown,true,sources), {
    markdown: fixture, sources: chosen.map(([id,item]) => [id,item.code])
  });
  const original = 'Drag test.\n\n' + a.code + '\n\n' + b.code + '\n\nEnding paragraph.\n';
  const swapped = 'Drag test.\n\n' + b.code + '\n\n' + a.code + '\n\nEnding paragraph.\n';
  expect(await page.evaluate(() => window.writerMilkdownEvaluation.exportBody())).toBe(original);
  const cards = page.locator('.ProseMirror > [data-writer-evaluation-graphic]');
  await expect(cards).toHaveCount(2);
  const before = await cards.allTextContents();
  const source = cards.nth(1);
  const target = cards.nth(0);
  // Drag the actual atom by its label to the top edge of the preceding atom.
  // Unlike rotateGraphics(), this travels through the browser's native
  // dragstart/dragover/drop event handling and ProseMirror's drag transaction.
  await source.locator('.writer-evaluation-graphic-label').dragTo(target, {targetPosition:{x:8,y:1}});
  await expect.poll(() => page.evaluate(() => window.writerMilkdownEvaluation.snapshot().activeSources.map(([id])=>id))).toEqual([bId,aId]);
  await expect(cards).toHaveCount(2);
  expect(await cards.allTextContents()).toEqual([before[1],before[0]]);
  expect(await page.evaluate(() => window.writerMilkdownEvaluation.exportBody())).toBe(swapped);
  await page.locator('.ProseMirror').focus();
  await page.keyboard.press('Control+z');
  await expect.poll(() => page.evaluate(() => window.writerMilkdownEvaluation.exportBody())).toBe(original);
  console.log('CREPE_NATIVE_DRAG ' + JSON.stringify({ moved:true, exact:true, undo:true }));
});

test('Crepe graphic edit routes through the actual Writer dialogs and local draft recovery', async ({page}) => {
  test.setTimeout(120000);
  hostFixture = hostFixture || await startWriterFixture();
  // Local, read-only fixture. The test-only bridge lives inside the existing
  // Writer closure and delegates to its real dialog and save implementations.
  // No production files, credentials, GitHub calls or new storage format.
  const bundlePath = path.join(root,'assets/writer.js');
  const liveWriter = fs.readFileSync(bundlePath,'utf8');
  const injection = String.raw`
    window.writerCrepeEvaluationHost = {
      state: () => getState(),
      open: id => openStructuredBlockById(id),
      persist: () => persistLocalAutosave()
    };
    const originalSaveStructuredBlock = saveStructuredBlock;
    saveStructuredBlock = function(type,label,code) {
      const editedId = editingStructuredBlockId;
      originalSaveStructuredBlock(type,label,code);
      if (editedId && htmlBlocks.has(editedId)) {
        const block = htmlBlocks.get(editedId);
        window.dispatchEvent(new CustomEvent('writer-crepe-evaluation:saved', {
          detail: { id: editedId, token: htmlBlockToken(block), code: block.code }
        }));
      }
    };
`;
  const closureEnd = liveWriter.lastIndexOf('\n})();');
  if (closureEnd < 0) throw new Error('Writer closure boundary missing');
  const instrumented = liveWriter.slice(0,closureEnd) + '\n' + injection + liveWriter.slice(closureEnd);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== hostFixture.origin) return route.abort();
    if (url.pathname === '/assets/writer.js') return route.fulfill({status:200,contentType:'text/javascript',body:instrumented});
    return route.continue();
  });
  // Use three real Writer-rendered cards from UFC 335 as a local-only draft.
  // A canonical dialog currently rebuilds its config from editable fields;
  // the test measures that behavior rather than fabricating an alternate form.
  const sample = sections.slice(0,3);
  expect(sample.map(code=>metadata(code).type)).toEqual(['tale','stats','pick']);
  await page.addInitScript(({sample}) => {
    if (localStorage.getItem('matlock-writer:new')) return;
    localStorage.setItem('matlock-writer:new', JSON.stringify({
      title:'Crepe Writer dialog integration QA', filename:'2026-12-07-crepe-integration-qa.md',
      body:'Intro.\n\n'+sample.join('\n\n')+'\n\nClosing paragraph.\n',
      htmlBlocks:[], currentPath:'', currentSha:'', currentPublished:false, savedAt:Date.now()
    }));
  },{sample});
  await page.goto(hostFixture.origin+'/write/?new=1',{waitUntil:'domcontentloaded'});
  await expect(page.locator('[data-editor-view]')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.writerCrepeEvaluationHost?.state().htmlBlocks.length)).toBe(3);
  await page.addStyleTag({content:themeCss});
  await page.addStyleTag({content:'.writer-crepe-evaluation-host{position:fixed;inset:80px 10px 10px auto;width:min(560px,48vw);overflow:auto;z-index:500;background:#fff;padding:12px}.writer-evaluation-graphic{position:relative}.writer-evaluation-graphic-edit{font:12px Arial;padding:5px 9px;cursor:pointer}'});
  await page.evaluate(() => {
    const panel=document.createElement('div');
    panel.className='writer-crepe-evaluation-host';
    const mount=document.createElement('div');
    mount.id='editor';
    panel.append(mount);
    document.body.append(panel);
  });
  await page.addScriptTag({content:bundle});
  const initial = await page.evaluate(() => window.writerCrepeEvaluationHost.state());
  const prepare = state => ({
    markdown: state.body.replace(/^\[HTML VISUAL · .*? · #[A-Za-z0-9_-]+\][ \t]*$/gm, token => fence+markerLang+'\n'+token.trim()+'\n'+fence),
    sources: state.htmlBlocks.map(block=>[block.id,block.code])
  });
  const prepared = prepare(initial);
  await page.evaluate(async ({markdown,sources}) => {
    const api=window.writerMilkdownEvaluation, host=window.writerCrepeEvaluationHost;
    await api.mount(markdown,true,sources);
    document.addEventListener('writer-crepe-evaluation:edit',event=>{
      const id=event.detail.token.match(/#([A-Za-z0-9_-]+)\]$/)?.[1];
      if(!id || !host.open(id)) throw new Error('Canonical Writer dialog could not be opened');
    });
    window.addEventListener('writer-crepe-evaluation:saved',event=>{
      const {id,token,code}=event.detail;
      api.updateGraphic(id,token,code);
    });
  },prepared);
  const before = await page.evaluate(() => window.writerMilkdownEvaluation.exportBody());
  expect(exactSections(before)).toEqual(initial.htmlBlocks.map(block=>block.code));
  const cases = [
    {type:'tale',field:'[data-tale-row-list] .writer-comparison-row:first-child [data-structured-a]',value:'CREPE DIALOG TALE QA'},
    {type:'stats',field:'[data-stats-row-list] .writer-comparison-row:first-child [data-structured-a]',value:'9.99'},
    {type:'pick',field:'[data-pick-note]',value:'CREPE DIALOG PICK QA'}
  ];
  const observedChanges=[];
  for(const item of cases){
    const original = initial.htmlBlocks.find(block=>metadata(block.code).type===item.type);
    const graphic = page.locator('[data-writer-evaluation-graphic]').filter({has:page.locator('section[data-writer-block="'+item.type+'"]')});
    const dialog=page.locator('[data-'+item.type+'-dialog]');
    const beforeState=await page.evaluate(()=>window.writerMilkdownEvaluation.snapshot().activeSources);
    await graphic.locator('.writer-evaluation-graphic-edit').click();
    await expect(dialog).toBeVisible();
    await dialog.locator(item.field).fill(item.value);
    await dialog.locator('[data-'+item.type+'-insert]').click();
    await expect(dialog).toBeHidden();
    await expect(graphic).toContainText(item.value);
    const current=await page.evaluate(()=>({writer:window.writerCrepeEvaluationHost.state(),crepe:window.writerMilkdownEvaluation.snapshot(),body:window.writerMilkdownEvaluation.exportBody()}));
    const edited=current.writer.htmlBlocks.find(block=>block.id===original.id);
    expect(edited).toBeTruthy();
    expect(current.crepe.activeSources).toEqual(current.writer.htmlBlocks.map(block=>[block.id,block.code]));
    const prior= new Map(beforeState);
    expect(current.crepe.activeSources.filter(([id,code])=>code!==prior.get(id)).map(([id])=>id)).toEqual([original.id]);
    expect(exactSections(current.body)).toEqual(current.writer.htmlBlocks.map(block=>block.code));
    expect(proseOnly(current.body)).toBe(proseOnly(before));
    const originalConfig=metadata(prior.get(original.id)).config;
    const editedConfig=metadata(edited.code).config;
    const expectedConfig=JSON.parse(JSON.stringify(originalConfig));
    if (item.type==='pick') expectedConfig.note=item.value;
    else expectedConfig.rows[0].a=item.value;
    const compare=(before,after,path='',out=[])=>{
      if (before===after) return out;
      if(before && after && typeof before==='object' && typeof after==='object'){
        for(const key of new Set([...Object.keys(before),...Object.keys(after)]))compare(before[key],after[key],path?path+'.'+key:key,out);
      }else out.push({path,before,after});
      return out;
    };
    const differences=compare(expectedConfig,editedConfig);
    observedChanges.push({type:item.type,unexpectedConfigChanges:differences});
    // The bridge must not hide changes made by Writer's real dialog.
    // Report and fail the adoption gate if existing metadata is discarded.
    expect.soft(differences,item.type+' dialog changed unrelated saved config fields').toEqual([]);
    // Canceling a real dialog must not change the selected graphic.
    await graphic.locator('.writer-evaluation-graphic-edit').click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    expect(await page.evaluate(()=>window.writerMilkdownEvaluation.exportBody())).toBe(current.body);
  }
  const saved = await page.evaluate(() => ({
    persisted:window.writerCrepeEvaluationHost.persist(),
    writer:window.writerCrepeEvaluationHost.state(),
    exported:window.writerMilkdownEvaluation.exportBody()
  }));
  expect(saved.persisted).toBe(true);
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(page.locator('[data-editor-view]')).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>window.writerCrepeEvaluationHost?.state().htmlBlocks.length)).toBe(3);
  const restored=await page.evaluate(()=>window.writerCrepeEvaluationHost.state());
  expect(restored.htmlBlocks).toEqual(saved.writer.htmlBlocks);
  expect(restored.body).toBe(saved.writer.body);
  // Reconstruct the Crepe surface from the same existing Writer recovery state.
  await page.evaluate(()=>{
    const mount=document.createElement('div');
    mount.id='editor';
    document.body.append(mount);
  });
  await page.addScriptTag({content:bundle});
  await page.evaluate(async ({markdown,sources})=>window.writerMilkdownEvaluation.mount(markdown,true,sources),prepare(restored));
  const reopened=await page.evaluate(()=>window.writerMilkdownEvaluation.exportBody());
  expect(exactSections(reopened)).toEqual(exactSections(saved.exported));
  expect(reopened,'round-trip through existing local recovery must preserve article spacing and prose').toBe(saved.exported);
  console.log('CREPE_WRITER_DIALOGS '+JSON.stringify({edits:observedChanges,cancelPreserved:true,localRecovery:true,retainedIds:restored.htmlBlocks.map(block=>block.id)}));
});
