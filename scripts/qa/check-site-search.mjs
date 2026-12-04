import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

const site = process.argv[2] || '_site';
const html = path => readFile(join(site, path), 'utf8');
const search = await html('search/index.html');
const home = await html('index.html');
const breakdowns = await html('breakdowns/index.html');
const writer = await html('write/index.html');

assert.match(home, /<form\b[^>]*class="navigation-search"[^>]*action="[^"]*\/search\/"[^>]*>\s*<input[^>]*type="search"[^>]*name="q"/, 'Header search submits the query to the results page');
const nav = home.match(/<ul\b[^>]*id="navigation-list"[^>]*>([\s\S]*?)<\/ul>/)?.[1] || '';
assert.deepEqual([...nav.matchAll(/<span>([^<]+)<\/span>/g)].map(([, label]) => label),
    ['Home', 'Breakdowns', 'Rankings', 'Matchmaker', 'Event Map', 'On This Day', 'News']);
assert.match(nav, /href="[^"]*\/event-map\/"/, 'Main navigation links to the Event Map');
assert.match(home, /<main\b[^>]*\bdata-pagefind-body\b/, 'Public homepage is indexed');
assert.match(breakdowns, /<main\b[^>]*\bdata-pagefind-body\b/, 'Public breakdowns are indexed');
assert.match(search, /<pagefind-input\b/, 'Search page has the Pagefind input');
assert.match(search, /<pagefind-results\b/, 'Search page has the Pagefind results');
assert.doesNotMatch(search, /<main\b[^>]*\bdata-pagefind-body\b/, 'Search page is excluded from the index');
assert.doesNotMatch(writer, /<main\b[^>]*\bdata-pagefind-body\b/, 'Writer is excluded from the index');

for (const retired of ['ufc-roster', 'mma-yellowpages', 'picture-gallery', 'assets/gallery']) {
    for (const output of [retired, `${retired}.html`]) {
        await assert.rejects(stat(join(site, output)), { code: 'ENOENT' }, `${output} must be absent from the build`);
    }
}

for (const asset of ['pagefind.js', 'pagefind-entry.json', 'pagefind-component-ui.js', 'pagefind-component-ui.css']) {
    assert.ok((await stat(join(site, 'pagefind', asset))).size > 0, `Generated Pagefind asset ${asset}`);
}
const index = JSON.parse(await readFile(join(site, 'pagefind/pagefind-entry.json'), 'utf8'));
assert.ok(Object.values(index.languages).some(language => language.page_count > 0), 'The public search index contains pages');
console.log('Public site search route, exclusions, and Pagefind assets verified.');
