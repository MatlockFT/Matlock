import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import publicationDates from '../../_writer/publication-dates.js';

const root = resolve(import.meta.dirname, '../..');
const postsDirectory = join(root, '_posts');
const now = Date.now();
const published = [];

for (const filename of (await readdir(postsDirectory)).filter(file => file.endsWith('.md'))) {
  const path = join(postsDirectory, filename);
  const markdown = await readFile(path, 'utf8');
  const updated = publicationDates.publishDuePost(markdown, filename, now);
  if (updated === null) continue;
  await writeFile(path, updated);
  published.push(filename);
}

if (published.length === 0) {
  console.log('No scheduled articles are due.');
} else {
  console.log('Published ' + published.length + ' scheduled article(s):');
  published.forEach(filename => console.log('- ' + filename));
}
