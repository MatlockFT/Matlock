const { test, expect, visualMode, waitForWriterSurface } = require('./writer-markdown-test.cjs');
const { startWriterFixture } = require('./writer-preview-fixture.cjs');

const name = 'Mapped Fighter';
const id = 'master-FTR-1234';
const fallbackDate = '2026-06-01';
const archiveDate = '2026-07-01';
const memberOrigin = 'https://members.mmamatlock.com';
let fixture;
test.beforeAll(async () => {
  fixture = await startWriterFixture({ memberFighters: [['mapped-fighter', id]] });
});
test.afterAll(async () => fixture.close());

async function openWriter(page, memberResponse, directoryIdentity = { id: 'mapped-fighter' }) {
  const memberQueries = [];
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
    ? route.continue() : route.abort());
  await page.route('**/assets/data/writer-fighters.json?*', route => route.fulfill({ json: {
    schemaVersion: 1, fighters: [{
      ...directoryIdentity, name, bio: { reach: '71"' }, latestBoutDate: fallbackDate,
      stats: { slpm: '3.50', sample: { latestBoutDate: fallbackDate } },
      recent: [{ date: fallbackDate, opponent: 'Earlier Opponent', result: 'W', method: 'Submission' }],
    }],
  } }));
  await page.route(memberOrigin + '/api/admin/writer/fighter-stats?*', route => {
    memberQueries.push(new URL(route.request().url()).search);
    return route.fulfill({
      status: memberResponse ? 200 : 403,
      headers: { 'Access-Control-Allow-Origin': fixture.origin, 'Access-Control-Allow-Credentials': 'true' },
      json: memberResponse || { error: 'Sign in required.' },
    });
  });
  await page.goto(fixture.origin + '/write/');
  await page.click('[data-library-new]');
  await waitForWriterSurface(page);
  return memberQueries;
}

async function select(page, tool) {
  await page.click('[data-tool="' + tool + '"]');
  const dialog = page.locator('[data-' + tool + '-dialog]');
  const input = dialog.locator(tool === 'tale' ? '[data-tale-a]' : '[data-stats-fighter="a"]');
  await input.fill(name);
  await dialog.locator('.writer-fighter-suggestion').first().click();
  return { dialog, input };
}

test('owner sees exact archive values and the inserted graphic survives a reload without a fetch', async ({ page }) => {
  const queries = await openWriter(page, { ok: true, fighterId: id, revision: 'a'.repeat(64), profile: {
    name, reach: '77"', stats: { slpm: '5.25', sample: { latestBoutDate: archiveDate } },
    recent: [{ date: archiveDate, opponent: 'New Opponent', result: 'L', method: 'Decision', promotion: 'UFC' }],
  } });
  const stats = await select(page,'stats');
  await expect(stats.input).toHaveAttribute('data-source-mode','referee-report');
  await expect(stats.dialog.locator('[data-structured-a]').first()).toHaveValue('5.25');
  await stats.dialog.locator('[data-stats-fighter="b"]').fill('Manual Opponent');
  await stats.dialog.locator('[data-stats-insert]').click();
  const preview = page.locator('[data-preview-content] [data-writer-block="stats"]');
  await expect(preview).toContainText('5.25');
  const config = await preview.getAttribute('data-writer-config');
  const visualGraphic=page.locator('[data-writer-crepe-root] section[data-writer-block="stats"]');
  if(visualMode)await expect(visualGraphic).toHaveAttribute('data-writer-config',config);
  const snapshot = await page.locator('#writer-body').inputValue();
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem('matlock-writer:new') || '{}').htmlBlocks?.[0]?.code || ''
  )).toContain(config);
  await page.reload();
  await waitForWriterSurface(page);
  await expect(page.locator('#writer-body')).toHaveValue(snapshot);
  await expect(preview).toHaveAttribute('data-writer-config',config);
  if(visualMode)await expect(visualGraphic).toHaveAttribute('data-writer-config',config);
  expect(queries).toEqual(['?id=' + id]);

  const tale = await select(page,'tale');
  await expect(tale.input).toHaveAttribute('data-source-mode','referee-report');
  await expect(tale.dialog.locator('[data-tale-form-list="a"] [data-recent-opponent]').first()).toHaveValue('New Opponent');
  await expect(tale.dialog.locator('[data-tale-last5="a"]')).toHaveValue('1-1');
  const values = await tale.dialog.locator('[data-structured-a]').evaluateAll(nodes => nodes.map(node => node.value));
  expect(values).toContain('77"');
  expect(queries).toEqual(['?id=' + id,'?id=' + id]);
});

test('an unmapped directory entry can use an exact verified UFCStats ID', async ({ page }) => {
  const ufcStatsId = 'aaaaaaaaaaaaaaaa';
  const queries = await openWriter(page,{ok:true,fighterId:id,ufcStatsId,revision:'a'.repeat(64),profile:{
    name,stats:{slpm:'5.50',sample:{latestBoutDate:archiveDate}},
  }},{id:'unmapped-fighter',ufcStatsId});
  const stats = await select(page,'stats');
  await expect(stats.input).toHaveAttribute('data-source-mode','referee-report');
  await expect(stats.dialog.locator('[data-structured-a]').first()).toHaveValue('5.50');
  expect(queries).toEqual(['?ufcStatsId=' + ufcStatsId]);
});

for (const [caseName, response] of [
  ['a mismatched fighter ID',{ok:true,fighterId:'master-FTR-4321',revision:'b'.repeat(64),
    profile:{name,stats:{slpm:'99.99',sample:{latestBoutDate:archiveDate}}}}],
  ['a signed-out owner',null],
  ['an older stat sample',{ok:true,fighterId:id,revision:'c'.repeat(64),
    profile:{name,stats:{slpm:'99.99',sample:{latestBoutDate:'2026-05-01'}}}}],
]) {
  test(caseName + ' leaves verified values in the graphic',async ({ page }) => {
    const queries = await openWriter(page,response);
    const stats = await select(page,'stats');
    await expect(stats.input.locator('xpath=..').locator('.writer-fighter-source-status')).toContainText('live refresh unavailable');
    await expect(stats.dialog.locator('[data-structured-a]').first()).toHaveValue('3.50');
    expect(queries).toEqual(['?id=' + id]);
  });
}
