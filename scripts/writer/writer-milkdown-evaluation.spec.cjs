// Read-only evaluation. No accounts, publishing or article writes.
const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const { build } = require('esbuild');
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
let bundle;
test.beforeAll(async () => {
  const result = await build({
    entryPoints: [path.join(__dirname, 'writer-milkdown-prototype.mjs')],
    bundle: true, write: false, platform: 'browser', format: 'iife', target: 'es2022', logLevel: 'warning'
  });
  bundle = result.outputFiles[0].text;
});
test.beforeEach(async ({ page }) => {
  await page.route('**/*', route => route.abort());
  await page.setContent('<!doctype html><html><body><div id="editor"></div></body></html>');
  await page.addScriptTag({ content: bundle });
});
test('native Milkdown import and serialization of the existing article', async ({ page }) => {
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
  console.log('MILKDOWN_NATIVE ' + JSON.stringify(report));
  // Diagnostic only, not an adoption gate.
});
test('protected graphics: load, edit prose, reorder and export all 39 without source or configuration loss', async ({ page }) => {
  test.setTimeout(120000);
  expect(restore(protectedBody).restored).toBe(body);
  const status = await page.evaluate(async markdown => window.writerMilkdownEvaluation.mount(markdown, true), protectedBody);
  const initial = await page.evaluate(() => ({
    markdown: window.writerMilkdownEvaluation.markdown(),
    snapshot: window.writerMilkdownEvaluation.snapshot()
  }));
  const initialExport = restore(initial.markdown);
  expect(initial.snapshot.tokens).toHaveLength(39);
  expect(initial.snapshot.headings.filter(h => originalHeadings.includes(h))).toHaveLength(13);
  await expect(page.locator('[data-writer-evaluation-graphic]')).toHaveCount(39);
  expect(initialExport.ids).toEqual(initialIds);
  expect(exactSections(initialExport.restored)).toEqual(sections);
  await page.evaluate(() => window.writerMilkdownEvaluation.selectFirstParagraphEnd());
  await page.keyboard.insertText(editText);
  const edited = restore(await page.evaluate(() => window.writerMilkdownEvaluation.markdown()));
  expect(edited.ids).toEqual(initialIds);
  expect(exactSections(edited.restored)).toEqual(sections);
  expect(edited.restored).toContain(firstParagraph + editText);
  await page.evaluate(() => window.writerMilkdownEvaluation.rotateGraphics());
  const moved = restore(await page.evaluate(() => window.writerMilkdownEvaluation.markdown()));
  const rotatedIds = initialIds.slice(1).concat(initialIds[0]);
  expect(moved.ids).toEqual(rotatedIds);
  expect(exactSections(moved.restored)).toEqual(rotatedIds.map(id => blocks.get(id).code));
  expect(exactSections(moved.restored).map(metadata)).toEqual(rotatedIds.map(id => metadata(blocks.get(id).code)));
  const expectedEdited = body.replace(firstParagraph, firstParagraph + editText);
  let i = 0;
  const expectedMoved = expectedEdited.replace(sectionPattern, () => blocks.get(rotatedIds[i++]).code);
  const report = {
    mode: 'protected', ...status, visibleGraphics: initial.snapshot.tokens.length,
    initialExact: initialExport.restored === body, editedOnlyIntendedText: edited.restored === expectedEdited,
    reorderedOnlyIntendedGraphics: moved.restored === expectedMoved,
    proseUnchangedAfterMove: proseOnly(moved.restored) === proseOnly(expectedEdited),
    configurationsPreserved: true,
    frontmatterPreserved: frontmatter[0] + initialExport.restored === article
  };
  console.log('MILKDOWN_PROTECTED ' + JSON.stringify(report));
  expect(report.initialExact, 'unmodified article body must be byte-for-byte identical').toBe(true);
  expect(report.editedOnlyIntendedText, 'only the intentional text edit may change source').toBe(true);
  expect(report.reorderedOnlyIntendedGraphics, 'only graphic positions and intentional edit may change source').toBe(true);
  expect(report.frontmatterPreserved).toBe(true);
});
test('links, emphasis, tables and literal HTML survive export after editing', async ({ page }) => {
  const fixture = 'First paragraph.\n\n## Example\n\n**Bold** and *italic* with [a link](https://example.com/source).\n\n| Stat | A | B |\n| --- | ---: | ---: |\n| Reach | 72 | 70 |\n\n> Quote\n\n<figure class="article-inline-video"><video controls src="/test.mp4"></video></figure>\n';
  await page.evaluate(async markdown => window.writerMilkdownEvaluation.mount(markdown, true), fixture);
  await page.evaluate(() => window.writerMilkdownEvaluation.selectFirstParagraphEnd());
  await page.keyboard.insertText(editText);
  const output = await page.evaluate(() => window.writerMilkdownEvaluation.markdown());
  const expected = fixture.replace('First paragraph.', 'First paragraph.' + editText);
  console.log('MILKDOWN_FORMAT ' + JSON.stringify({ exact: output === expected, link: output.includes('https://example.com/source'), table: output.includes('Reach'), literalHtml: output.includes('<figure class="article-inline-video">') }));
  expect(output, 'unaltered markup must round-trip with a real prose edit').toBe(expected);
});
