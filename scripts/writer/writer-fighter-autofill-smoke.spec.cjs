const { test, expect, visualMode, waitForWriterSurface } = require('./writer-markdown-test.cjs');
const { startWriterFixture } = require('./writer-preview-fixture.cjs');
let fixture;
let BASE = process.env.WRITER_BASE_URL || 'https://mmamatlock.com/write/';
test.beforeAll(async()=>{
  if(visualMode&&!process.env.WRITER_BASE_URL){
    fixture=await startWriterFixture();
    BASE=fixture.origin+'/write/';
  }
});
test.afterAll(async()=>{if(fixture)await fixture.close();});

test('fighter lookup autofills verified stats and live UFCStats can override them', async ({ page }) => {
  test.setTimeout(45000);
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.route('**/assets/data/writer-fighters.json?writer-fighters=*', async route => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        schemaVersion: 1,
        generatedAt: '2026-09-26T18:00:00.000Z',
        builtAt: '2026-09-26T18:00:00.000Z',
        mirrorThrough: '2026-09-26',
        fighters: [{
          id: 'lookup-fighter',
          name: 'Lookup Fighter',
          division: 'Lightweight',
          record: '12-2-0',
          ufcRecord: '6-1-0',
          recordOutsideUfc: '6-1-0',
          rank: 9,
          booking: { date:'2026-11-03', opponentId:'lookup-opponent' },
          image: 'https://example.com/lookup.png',
          checkedAt: '2026-09-26T18:00:00.000Z',
          ufcStatsId: 'aaaaaaaaaaaaaaaa',
          sourceUrl: 'https://ufcstats.com/fighter-details/aaaaaaaaaaaaaaaa',
          latestBoutDate: '2026-09-01',
          mirrorThrough: '2026-09-26',
          bio: { height: '5\' 10"', reach: '72"', dob: 'Jan 01, 1998' },
          stats: {
            slpm: '4.44',
            sapm: '2.22',
            strAccuracy: '50%',
            strDefense: '60%',
            tdAvg: '1.50',
            tdAccuracy: '40%',
            tdDefense: '70%',
            subAvg: '0.50',
            sample: { fights: 5, minutes: 50, latestBoutDate: '2026-09-01' }
          },
          career: {
            winsByKnockout: 5,
            winsBySubmission: 2,
            totalFinishes: 7,
            decisionWins: 5,
            unanimousDecisionWins: 4,
            splitDecisionWins: 1,
            majorityDecisionWins: 0,
            otherDecisionWins: 0,
            decisionBreakdownComplete: true
          },
          recent: [{
            result: 'W',
            opponent: 'Recent Opponent',
            method: 'Decision - Unanimous',
            date: '2026-09-01'
          }],
          historyComplete: true,
          history: [{
            result: 'W',
            opponent: 'Recent Opponent',
            method: 'Decision - Unanimous',
            date: '2026-09-01'
          },{
            result: 'W',
            opponent: 'Old Opponent',
            method: 'KO/TKO',
            date: '2024-01-01'
          }]
        }]
      })
    });
  });

  await page.route('https://mmamatlock-writer-auth.fighttalkmma.workers.dev/api/writer/fighter*', async route => {
    const requestUrl = new URL(route.request().url());
    if (['Recent Opponent','Old Opponent'].includes(requestUrl.searchParams.get('name'))) {
      const opponentName=requestUrl.searchParams.get('name');
      await route.fulfill({
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({
          ok: true,
          source: 'career fallback',
          mode: 'live',
          liveUfcStats: false,
          liveUfcProfile: false,
          liveCareerFallback: true,
          fetchedAt: '2026-09-26T18:01:00.000Z',
          profile: {
            name: opponentName,
            record: opponentName === 'Recent Opponent' ? '10-2-0' : '20-8-0'
          }
        })
      });
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 80));
    await route.fulfill({
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        ok: true,
        source: 'UFCStats+UFC.com',
        mode: 'live',
        liveUfcStats: true,
        liveUfcProfile: true,
        fetchedAt: '2026-09-26T18:01:00.000Z',
        sourceUrl: 'https://ufcstats.com/fighter-details/aaaaaaaaaaaaaaaa',
        profile: {
          statsId: 'aaaaaaaaaaaaaaaa',
          name: 'Lookup Fighter',
          record: '12-2-0',
          height: '5\' 10"',
          reach: '72"',
          dob: 'Jan 01, 1998',
          stats: {
            slpm: '9.99',
            sapm: '1.11',
            strAccuracy: '61%',
            strDefense: '67%',
            tdAvg: '2.50',
            tdAccuracy: '50%',
            tdDefense: '80%',
            subAvg: '0.70'
          },
          career: {
            winsByKnockout: 6,
            winsBySubmission: 2,
            totalFinishes: 8,
            decisionWins: 4,
            unanimousDecisionWins: 3,
            splitDecisionWins: 1
          },
          ufcRecord: '6-1-0',
          latestBoutDate: '2026-09-01',
          recent: [{
            result: 'W',
            opponent: 'Recent Opponent',
            method: 'Decision - Unanimous',
            date: '2026-09-01'
          }]
        }
      })
    });
  });

  await page.route('https://mmamatlock-writer-auth.fighttalkmma.workers.dev/**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/writer/fighter') return route.fallback();
    if (url.pathname.endsWith('/auth/github/health')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ ok: true, configured: false })
      });
    }
    return route.fulfill({
      status: 401,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ ok: false })
    });
  });

  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.click('[data-library-new]');
  await waitForWriterSurface(page);
  await page.click('[data-tool="stats"]');

  const dialog = page.locator('[data-stats-dialog]');
  await expect(dialog).toBeVisible();
  const input = dialog.locator('[data-stats-fighter="a"]');
  await input.fill('Lookup');

  const suggestion = dialog.locator('.writer-fighter-suggestion').first();
  await expect(suggestion).toContainText('Lookup Fighter');
  await suggestion.click();

  const firstRow = dialog.locator('[data-stats-row-list] .writer-comparison-row').first();
  await expect(firstRow.locator('[data-structured-a]')).toHaveValue('4.44');
  const sourceStatus = input.locator('xpath=..').locator('.writer-fighter-source-status');
  await expect(sourceStatus).toContainText('checking live');

  await expect(firstRow.locator('[data-structured-a]')).toHaveValue('9.99');
  // A live stat refresh can succeed while a later booked fight remains missing
  // from its dated sample. Keep the visible update-pending warning in that case.
  await expect(sourceStatus).toContainText('Update pending');
  await expect(input).toHaveAttribute('data-source-mode', 'live');

  dialog.locator('[value="cancel"]').first().click();
  await page.click('[data-tool="tale"]');
  const taleDialog = page.locator('[data-tale-dialog]');
  const taleA = taleDialog.locator('[data-tale-a]');
  await taleA.fill('Lookup');
  await taleDialog.locator('.writer-fighter-suggestion').first().click();
  await expect(taleDialog.locator('[data-tale-last5="a"]')).toHaveValue('1-0');
  await expect(taleA).toHaveAttribute('data-booking-date','2026-11-03');

  const taleRows = taleDialog.locator('[data-tale-row-list] .writer-comparison-row');
  await expect(taleRows).toHaveCount(11);
  await expect(taleRows.nth(6).locator('[data-structured-label]')).toHaveValue('Total Finishes');
  await expect(taleRows.nth(6).locator('[data-structured-a]')).toHaveValue('8');
  await expect(taleRows.nth(7).locator('[data-structured-label]')).toHaveValue('TKO / KO');
  await expect(taleRows.nth(7).locator('[data-structured-a]')).toHaveValue('6');
  await expect(taleRows.nth(8).locator('[data-structured-label]')).toHaveValue('Submission');
  await expect(taleRows.nth(8).locator('[data-structured-a]')).toHaveValue('2');
  await expect(taleRows.nth(9).locator('[data-structured-label]')).toHaveValue('Unanimous Decision');
  await expect(taleRows.nth(9).locator('[data-structured-a]')).toHaveValue('3');
  await expect(taleRows.nth(10).locator('[data-structured-label]')).toHaveValue('Split Decision');
  await expect(taleRows.nth(10).locator('[data-structured-a]')).toHaveValue('1');
  await expect(taleDialog.locator('[data-tale-opponents-record="a"]')).toHaveValue('30-10');
  await expect(taleDialog.locator('[data-tale-opponents-pct="a"]')).toHaveValue('75%');

  expect(pageErrors).toEqual([]);
});


test('Brad Tavares stays complete when the live probe fails', async ({ page }) => {
  test.setTimeout(45000);
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.route('https://mmamatlock-writer-auth.fighttalkmma.workers.dev/api/writer/fighter*', async route => {
    await route.fulfill({
      status: 502,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ ok:false, error:'simulated live source outage' })
    });
  });

  await page.goto(BASE, { waitUntil:'domcontentloaded' });
  await page.click('[data-library-new]');
  await waitForWriterSurface(page);

  await page.click('[data-tool="stats"]');
  const statsDialog = page.locator('[data-stats-dialog]');
  const statsInput = statsDialog.locator('[data-stats-fighter="a"]');
  await statsInput.fill('Brad Tavares');
  await statsDialog.locator('.writer-fighter-suggestion', { hasText:'Brad Tavares' }).first().click();

  const statValues = await statsDialog.locator('[data-stats-row-list] [data-structured-a]').evaluateAll(nodes =>
    nodes.map(node => node.value.trim())
  );
  expect(statValues).toHaveLength(8);
  expect(statValues.every(Boolean)).toBe(true);
  await expect(statsInput.locator('xpath=..').locator('.writer-fighter-source-status')).toContainText('Verified stats loaded');

  await statsDialog.locator('button[value="cancel"]').first().click();

  await page.click('[data-tool="tale"]');
  const taleDialog = page.locator('[data-tale-dialog]');
  const taleInput = taleDialog.locator('[data-tale-a]');
  await taleInput.fill('Brad Tavares');
  await taleDialog.locator('.writer-fighter-suggestion', { hasText:'Brad Tavares' }).first().click();

  const taleRows = taleDialog.locator('[data-tale-row-list] .writer-comparison-row');
  await expect(taleRows).toHaveCount(11);
  const taleValues = await taleRows.locator('[data-structured-a]').evaluateAll(nodes =>
    nodes.map(node => node.value.trim())
  );
  expect(taleValues.every(Boolean)).toBe(true);

  await expect(taleRows.nth(6).locator('[data-structured-a]')).not.toHaveValue('');
  await expect(taleRows.nth(7).locator('[data-structured-a]')).not.toHaveValue('');
  await expect(taleRows.nth(8).locator('[data-structured-a]')).not.toHaveValue('');
  await expect(taleRows.nth(9).locator('[data-structured-a]')).not.toHaveValue('');
  await expect(taleRows.nth(10).locator('[data-structured-a]')).not.toHaveValue('');
  await expect(taleInput.locator('xpath=..').locator('.writer-fighter-source-status')).toContainText('Verified stats loaded');

  expect(pageErrors).toEqual([]);
});



test('partial cached career is completed by the verified live fallback', async ({ page }) => {
  test.setTimeout(45000);
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.route('**/assets/data/writer-fighters.json?writer-fighters=*', async route => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        schemaVersion: 1,
        generatedAt: '2026-09-26T21:40:00.000Z',
        builtAt: '2026-09-26T21:40:00.000Z',
        mirrorThrough: '2026-09-19',
        fighters: [{
          id: 'partial-career',
          name: 'Partial Career',
          division: 'Welterweight',
          record: '9-2-0',
          ufcRecord: '1-0-0',
          recordOutsideUfc: '8-2-0',
          rank: null,
          image: '',
          checkedAt: '2026-09-26T21:40:00.000Z',
          ufcStatsId: 'bbbbbbbbbbbbbbbb',
          sourceUrl: 'https://ufcstats.com/fighter-details/bbbbbbbbbbbbbbbb',
          latestBoutDate: '2026-08-01',
          mirrorThrough: '2026-09-19',
          bio: { height: '6\' 0"', reach: '75"', dob: 'Jan 02, 1997', weight: '170 lbs.' },
          stats: {
            slpm: '3.50',
            sapm: '2.20',
            strAccuracy: '48%',
            strDefense: '58%',
            tdAvg: '1.10',
            tdAccuracy: '42%',
            tdDefense: '71%',
            subAvg: '0.30',
            sample: { fights: 1, minutes: 15, latestBoutDate: '2026-08-01' }
          },
          career: {
            winsByKnockout: null,
            winsBySubmission: null,
            totalFinishes: null,
            decisionWins: null,
            unanimousDecisionWins: 0,
            splitDecisionWins: 0,
            majorityDecisionWins: 0,
            otherDecisionWins: 0,
            decisionBreakdownComplete: false
          },
          recent: [{
            result: 'W',
            opponent: 'UFC Opponent',
            method: 'Decision - Unanimous',
            date: '2026-08-01'
          }]
        }]
      })
    });
  });

  await page.route('https://mmamatlock-writer-auth.fighttalkmma.workers.dev/api/writer/fighter*', async route => {
    await new Promise(resolve => setTimeout(resolve, 120));
    await route.fulfill({
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        ok: true,
        source: 'UFCStats+UFC.com+career fallback',
        mode: 'live',
        liveUfcStats: false,
        liveUfcProfile: false,
        liveCareerFallback: true,
        completeCareer: true,
        careerSource: 'UFCFight.net',
        careerSourceUrl: 'https://ufcfight.net/partial-career/',
        fetchedAt: '2026-09-26T21:41:00.000Z',
        profile: {
          name: 'Partial Career',
          record: '9-2-0',
          career: {
            winsByKnockout: 4,
            winsBySubmission: 2,
            totalFinishes: 6,
            decisionWins: 3,
            unanimousDecisionWins: 2,
            splitDecisionWins: 1,
            majorityDecisionWins: 0,
            otherDecisionWins: 0,
            decisionBreakdownComplete: true
          }
        }
      })
    });
  });

  await page.goto(BASE, { waitUntil:'domcontentloaded' });
  await page.click('[data-library-new]');
  await waitForWriterSurface(page);
  await page.click('[data-tool="tale"]');

  const dialog = page.locator('[data-tale-dialog]');
  const input = dialog.locator('[data-tale-a]');
  await input.fill('Partial Career');
  await dialog.locator('.writer-fighter-suggestion', { hasText:'Partial Career' }).click();

  const rows = dialog.locator('[data-tale-row-list] .writer-comparison-row');
  await expect(rows).toHaveCount(11);

  await expect(rows.nth(6).locator('[data-structured-a]')).toHaveValue('6');
  await expect(rows.nth(7).locator('[data-structured-a]')).toHaveValue('4');
  await expect(rows.nth(8).locator('[data-structured-a]')).toHaveValue('2');
  await expect(rows.nth(9).locator('[data-structured-a]')).toHaveValue('2');
  await expect(rows.nth(10).locator('[data-structured-a]')).toHaveValue('1');

  const status = input.locator('xpath=..').locator('.writer-fighter-source-status');
  await expect(status).toContainText('career checked live via UFCFight.net');
  await expect(input).toHaveAttribute('data-source-mode', 'live-profile');

  const values = await rows.locator('[data-structured-a]').evaluateAll(nodes =>
    nodes.map(node => node.value.trim())
  );
  expect(values.every(Boolean)).toBe(true);
  expect(pageErrors).toEqual([]);
});

test('fighters without a UFCStats sample show explicit N/A instead of blanks', async ({ page }) => {
  test.setTimeout(45000);
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.route('**/assets/data/writer-fighters.json?writer-fighters=*', async route => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        schemaVersion: 1,
        generatedAt: '2026-09-26T21:32:12.000Z',
        builtAt: '2026-09-26T21:32:12.000Z',
        mirrorThrough: '2026-09-19',
        fighters: [{
          id: 'new-signing',
          name: 'New Signing',
          division: 'Lightweight',
          record: '6-0-0',
          ufcRecord: '0-0-0',
          recordOutsideUfc: '6-0-0',
          image: '',
          checkedAt: '2026-09-26T21:32:12.000Z',
          ufcStatsId: '',
          sourceUrl: null,
          latestBoutDate: null,
          bio: { height: null, reach: null, dob: null },
          stats: null,
          career: {
            winsByKnockout: 5,
            winsBySubmission: 0,
            totalFinishes: 5,
            decisionWins: 1,
            unanimousDecisionWins: 1,
            splitDecisionWins: 0,
            majorityDecisionWins: 0,
            otherDecisionWins: 0,
            decisionBreakdownComplete: true
          },
          recent: []
        }]
      })
    });
  });

  await page.route('https://mmamatlock-writer-auth.fighttalkmma.workers.dev/api/writer/fighter*', async route => {
    await route.fulfill({
      status: 502,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ ok:false, error:'simulated unavailable live sources' })
    });
  });

  await page.goto(BASE, { waitUntil:'domcontentloaded' });
  await page.click('[data-library-new]');
  await waitForWriterSurface(page);

  await page.click('[data-tool="stats"]');
  const statsDialog = page.locator('[data-stats-dialog]');
  const statsInput = statsDialog.locator('[data-stats-fighter="a"]');
  await statsInput.fill('New Signing');
  await statsDialog.locator('.writer-fighter-suggestion', { hasText:'New Signing' }).click();

  const statValues = await statsDialog.locator('[data-stats-row-list] [data-structured-a]').evaluateAll(nodes =>
    nodes.map(node => node.value.trim())
  );
  expect(statValues).toHaveLength(8);
  expect(statValues.every(value => value === 'N/A')).toBe(true);

  await statsDialog.locator('button[value="cancel"]').first().click();
  await page.click('[data-tool="tale"]');

  const taleDialog = page.locator('[data-tale-dialog]');
  const taleInput = taleDialog.locator('[data-tale-a]');
  await taleInput.fill('New Signing');
  await taleDialog.locator('.writer-fighter-suggestion', { hasText:'New Signing' }).click();

  const taleValues = await taleDialog.locator('[data-tale-row-list] [data-structured-a]').evaluateAll(nodes =>
    nodes.map(node => node.value.trim())
  );
  expect(taleValues).toHaveLength(11);
  expect(taleValues.every(Boolean)).toBe(true);
  expect(taleValues).toContain('N/A');

  expect(pageErrors).toEqual([]);
});


test("UFCStats-only fighters populate Writer stats without a fake UFC.com slug", async ({ page }) => {
  test.setTimeout(45000);
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.route('**/assets/data/writer-fighters.json?writer-fighters=*', async route => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        schemaVersion: 1,
        generatedAt: '2026-10-16T00:00:00.000Z',
        builtAt: '2026-10-16T00:00:00.000Z',
        mirrorThrough: '2026-10-15',
        fighters: [{
          id: 'ufcstats-bb2c3c3a466224af',
          name: "Lone'er Kavanagh",
          athleteSlug: null,
          record: null,
          ufcRecord: '3-0-0',
          recordOutsideUfc: null,
          ufcStatsId: 'bb2c3c3a466224af',
          sourceUrl: 'https://ufcstats.com/fighter-details/bb2c3c3a466224af',
          bio: { height: '5 ft 6 inches', reach: '67"', dob: 'Jun 09, 1999' },
          stats: {
            slpm: '4.50', sapm: '2.10', strAccuracy: '52%', strDefense: '61%',
            tdAvg: '1.25', tdAccuracy: '40%', tdDefense: '70%', subAvg: '0.25',
            sample: { fights: 3, minutes: 30, latestBoutDate: '2026-07-25' }
          },
          career: null,
          recent: []
        }]
      })
    });
  });

  await page.route('**/api/writer/fighter*', async route => {
    const url = new URL(route.request().url());
    expect(url.searchParams.get('id')).toBe('bb2c3c3a466224af');
    expect(url.searchParams.get('slug')).toBe('');
    await route.fulfill({
      status: 502,
      contentType: 'application/json',
      body: JSON.stringify({ ok:false, error:'simulated live source outage' })
    });
  });

  await page.goto(BASE, { waitUntil:'domcontentloaded' });
  await page.click('[data-library-new]');
  await waitForWriterSurface(page);
  await page.click('[data-tool="stats"]');

  const dialog = page.locator('[data-stats-dialog]');
  const input = dialog.locator('[data-stats-fighter="a"]');
  await input.fill("Lone'er Kavanagh");
  await dialog.locator('.writer-fighter-suggestion', { hasText:"Lone'er Kavanagh" }).first().click();

  const values = await dialog.locator('[data-stats-row-list] [data-structured-a]').evaluateAll(nodes =>
    nodes.map(node => node.value.trim())
  );
  expect(values).toEqual(['4.50','2.10','52%','61%','1.25','40%','70%','0.25']);
  await expect(input).toHaveValue("Lone'er Kavanagh");
  expect(pageErrors).toEqual([]);
});


// Exercise the deployed directory, not a synthetic fixture, for the same-name collision.
test('both Bruno Silva identities select independently from the live directory', async ({ page, request }) => {
  test.setTimeout(60000);
  const url = new URL('/assets/data/writer-fighters.json', BASE);
  url.searchParams.set('identity-check', String(Date.now()));
  const response = await request.get(url.toString());
  expect(response.ok()).toBe(true);
  const directory = await response.json();
  const profiles = directory.fighters.filter(f => f.name === 'Bruno Silva');
  const bulldog = profiles.find(f => f.ufcStatsId === '294aa73dbf37d281');
  const blindado = profiles.find(f => f.ufcStatsId === '12ebd7d157e91701');
  expect(bulldog?.nickname).toBe('Bulldog');
  expect(blindado?.nickname).toBe('Blindado');
  expect(bulldog.id).not.toBe(blindado.id);
  expect(bulldog.ambiguousName).toBe(true);
  expect(blindado.ambiguousName).toBe(true);
  expect(bulldog.stats.sample.fights).toBeGreaterThanOrEqual(12);
  expect(blindado.stats.sample.fights).toBeGreaterThanOrEqual(11);
  const liveLookups = [];
  page.on('request', req => {
    if (new URL(req.url()).pathname === '/api/writer/fighter') liveLookups.push(req.url());
  });
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.click('[data-library-new]');
  await page.click('[data-tool="stats"]');
  const dialog = page.locator('[data-stats-dialog]');
  const fields = { a: bulldog, b: blindado };
  const keys = ['slpm', 'sapm', 'strAccuracy', 'strDefense', 'tdAvg', 'tdAccuracy', 'tdDefense', 'subAvg'];
  for (const [side, fighter] of Object.entries(fields)) {
    const input = dialog.locator('[data-stats-fighter="' + side + '"]');
    const host = input.locator('xpath=..');
    await input.fill('Bruno Silva');
    await expect(host.locator('.writer-fighter-suggestion', { hasText: 'Bulldog' })).toBeVisible();
    await expect(host.locator('.writer-fighter-suggestion', { hasText: 'Blindado' })).toBeVisible();
    await input.press('Enter');
    await expect(host.locator('.writer-fighter-source-status')).toContainText('Choose the correct fighter');
    expect(await input.getAttribute('data-fighter-id')).toBeNull();
    await host.locator('.writer-fighter-suggestion', { hasText: fighter.nickname }).click();
    await expect(input).toHaveAttribute('data-ufc-stats-id', fighter.ufcStatsId);
    await expect(input).toHaveAttribute('data-source-mode', 'verified-cache');
    const rows = dialog.locator('[data-stats-row-list] [data-structured-' + side + ']');
    await expect(rows).toHaveCount(keys.length);
    for (const [index, key] of keys.entries()) {
      await expect(rows.nth(index)).toHaveValue(String(fighter.stats[key]));
    }
  }
  expect(liveLookups).toEqual([]);
  await dialog.locator('button[value="cancel"]').first().click();
  await page.click('[data-tool="tale"]');
  const tale = page.locator('[data-tale-dialog]');
  for (const [side, fighter] of Object.entries(fields)) {
    const input = tale.locator('[data-tale-' + side + ']');
    await input.fill('Bruno Silva');
    await input.locator('xpath=..').locator('.writer-fighter-suggestion', { hasText: fighter.nickname }).click();
    await expect(input).toHaveAttribute('data-ufc-stats-id', fighter.ufcStatsId);
    const rows = tale.locator('[data-tale-row-list] .writer-comparison-row');
    await expect(rows.nth(4).locator('[data-structured-label]')).toHaveValue('UFC Record');
    await expect(rows.nth(4).locator('[data-structured-' + side + ']')).toHaveValue(fighter.ufcRecord);
  }
  expect(liveLookups).toEqual([]);
});
