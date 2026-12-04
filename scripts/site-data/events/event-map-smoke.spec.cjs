const { test, expect } = require('@playwright/test');

const BASE = process.env.EVENT_MAP_BASE_URL || 'https://mmamatlock.com/event-map/';
const unitedStates = new URL(BASE);
unitedStates.searchParams.set('region', 'north-america');
unitedStates.searchParams.set('country', 'united-states');

async function expectCameraFinished(page) {
  await expect(page.locator('[data-event-map]')).not.toHaveAttribute('data-map-focusing', 'true');
}

async function ready(page, url = BASE, { expectPins = true } = {}) {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-map-loading]')).toBeHidden({ timeout: 30000 });
  // The same canvas serves desktop and the mobile Map view.
  if (expectPins) await expect(page.locator('.event-map-pin-group').first()).toHaveCount(1, { timeout: 30000 });
  return pageErrors;
}

async function title(page) {
  return (await page.locator('[data-detail-title]').textContent() || '').trim();
}

async function expectNoHorizontalOverflow(page, tolerance = 2) {
  const overflow = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    page: document.documentElement.scrollWidth
  }));
  expect(overflow.page - overflow.viewport).toBeLessThanOrEqual(tolerance);
}

async function expectMapResults(page, countries) {
  await expect(page.locator('[data-event-list-scope="map"]')).toHaveAttribute('aria-pressed', 'true');
  const events = await page.locator('.event-map-pin-group').evaluateAll(pins =>
    pins.flatMap(pin => pin.__data__.events.map(({ mapId, countrySlug }) => ({ mapId, countrySlug })))
  );
  const resultIds = await page.locator('.event-map-result').evaluateAll(rows => rows.map(row => row.dataset.eventId));
  expect(events.every(event => countries.includes(event.countrySlug))).toBe(true);
  expect(resultIds.sort()).toEqual(events.map(event => event.mapId).sort());
}

async function expectActionUrls(page) {
  const calendarHref = await page.locator('[data-detail-calendar]').getAttribute('href');
  expect(calendarHref || '').toMatch(/^blob:/);

  const source = page.locator('[data-detail-source]:not([hidden])');
  if (await source.count()) expect(await source.getAttribute('href')).toMatch(/^https?:\/\//);

  const watch = page.locator('[data-detail-watch]:not([hidden])');
  if (await watch.count()) expect(await watch.getAttribute('href')).toMatch(/^https:\/\//);
  await expect(page.locator('[data-detail-tickets], [data-detail-share], [data-detail-lock-state], .event-map-legend')).toHaveCount(0);
}

test.describe('Event Map desktop interaction chain', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('world globe rotates without selecting and resets to its initial position', async ({ page }) => {
    await ready(page);
    await page.locator('[data-region="world"]').click();
    const map = page.locator('[data-map-svg]');
    await expect(map).toHaveAttribute('viewBox', '0 0 960 480');
    await expect(map.locator('[data-place-name="Brazil"]')).toHaveCount(1);
    await expect(map.locator('[data-place-name="Antarctica"]')).toHaveCount(0);
    expect((await map.boundingBox()).height).toBeLessThan(550);
    const brazil = map.locator('[data-place-name="Brazil"]');
    const original = await brazil.getAttribute('d');
    const sphere = map.locator('.event-map-globe-sphere');
    await sphere.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await sphere.boundingBox();
    await page.mouse.move(x + width * .52, y + height * .72);
    await page.mouse.down();
    await page.mouse.move(x + width * .74, y + height * .75, { steps: 10 });
    await page.mouse.up();
    await expect(brazil).not.toHaveAttribute('d', original);
    await expect(page.locator('[data-event-detail]')).toBeHidden();
    expect(new URL(page.url()).searchParams.has('event')).toBe(false);
    await page.locator('[data-map-zoom-reset]').click();
    await expect(brazil).toHaveAttribute('d', original);
  });

  test('first through later selections, history, hover, zoom and results stay coherent', async ({ page }) => {
    const pageErrors = await ready(page, unitedStates.toString());
    const singles = page.locator('.event-map-pin-group:not(.event-map-cluster)');
    const count = await singles.count();
    expect(count).toBeGreaterThan(0);

    const colorado = page.locator('[data-state="CO"]');
    const bounds = await colorado.boundingBox();
    await colorado.hover({ position: { x: bounds.width * .33, y: bounds.height * .30 } });
    await expect(page.locator('.event-map-place-label[visibility="visible"]')).toHaveText('Colorado');
    await expect(page.locator('.event-map-popover')).toBeHidden();

    await singles.nth(0).hover();
    await expect(page.locator('.event-map-popover')).toBeVisible();
    await expect(singles.nth(0).locator('title')).toHaveCount(0);
    await expect(page.locator('[data-event-detail-card]')).toBeHidden();

    await singles.nth(0).click();
    await expect(page.locator('[data-event-detail-card]')).toBeVisible();
    const firstTitle = await title(page);
    const firstUrl = page.url();
    expect(new URL(firstUrl).searchParams.get('event')).toBeTruthy();
    await expectActionUrls(page);

    if (count > 1) {
      await page.locator('[data-map-zoom-reset]').click();
      await singles.nth(1).hover();
      await page.waitForTimeout(120);
      await expect.poll(() => title(page)).toBe(firstTitle);

      await singles.nth(1).click();
      await expectCameraFinished(page);
      const secondTitle = await title(page);
      const secondUrl = page.url();
      expect(secondTitle).not.toBe('');
      expect(secondTitle).not.toBe(firstTitle);
      expect(secondUrl).not.toBe(firstUrl);

      if (count > 2) {
        await page.locator('[data-map-zoom-reset]').click();
        await singles.nth(2).click();
        await expectCameraFinished(page);
        const thirdTitle = await title(page);
        expect(thirdTitle).not.toBe('');
        expect(thirdTitle).not.toBe(secondTitle);

        await page.goBack();
        await expect.poll(() => title(page), { timeout: 5000 }).toBe(secondTitle);
        await page.goBack();
        await expect.poll(() => title(page), { timeout: 5000 }).toBe(firstTitle);
        expect(page.url()).toBe(firstUrl);

        await page.goForward();
        await expect.poll(() => title(page), { timeout: 5000 }).toBe(secondTitle);
        await page.goBack();
        await expect.poll(() => title(page), { timeout: 5000 }).toBe(firstTitle);
      } else {
        await page.goBack();
        await expect.poll(() => title(page), { timeout: 5000 }).toBe(firstTitle);
        expect(page.url()).toBe(firstUrl);
      }
    }

    await page.locator('[data-map-zoom-in]').click();
    await page.waitForTimeout(350);
    await expect.poll(() => title(page)).toBe(firstTitle);
    await page.locator('[data-map-zoom-out]').click();
    await page.waitForTimeout(350);
    await expect.poll(() => title(page)).toBe(firstTitle);

    await page.locator('[data-range="week"]').click();
    await expect(page.locator('[data-range="week"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('[data-range="all"]').click();
    await expect(page.locator('[data-range="all"]')).toHaveAttribute('aria-pressed', 'true');

    const results = page.locator('.event-map-result');
    expect(await results.count()).toBeGreaterThan(0);
    await results.first().click();
    await expect(page.locator('[data-event-detail-card]')).toBeVisible();
    expect(new URL(page.url()).searchParams.get('event')).toBeTruthy();
    await expectActionUrls(page);
    await expectNoHorizontalOverflow(page);

    expect(pageErrors).toEqual([]);
  });

  test('a committed deep link survives direct load and reload', async ({ page }) => {
    const pageErrors = await ready(page);
    const single = page.locator('.event-map-pin-group:not(.event-map-cluster)').first();
    await single.click();
    await expect(page.locator('[data-event-detail-card]')).toBeVisible();
    const selectedTitle = await title(page);
    const selectedUrl = page.url();
    expect(new URL(selectedUrl).searchParams.get('event')).toBeTruthy();

    await page.goto(selectedUrl, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-map-loading]')).toBeHidden({ timeout: 30000 });
    await expect.poll(() => title(page), { timeout: 10000 }).toBe(selectedTitle);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-map-loading]')).toBeHidden({ timeout: 30000 });
    await expect.poll(() => title(page), { timeout: 10000 }).toBe(selectedTitle);
    await expectActionUrls(page);
    expect(pageErrors).toEqual([]);
  });
});

test.describe('Event Map mobile interaction chain', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('repeated pin taps, history, zoom, controls and clusters remain touch-safe', async ({ page }) => {
    const pageErrors = await ready(page, unitedStates.toString());
    await page.locator('[data-map-view="map"]').tap();
    await expect(page.locator('.event-map-pin-group').first()).toBeVisible();
    const singles = page.locator('.event-map-pin-group:not(.event-map-cluster)');
    const count = await singles.count();
    expect(count).toBeGreaterThan(0);

    // Playwright may naturally scroll a later pin into view. Measure only
    // movement caused by selecting a visible pin, not prior browser positioning.
    await singles.nth(0).scrollIntoViewIfNeeded();
    const beforeFirst = await page.evaluate(() => window.scrollY);
    await singles.nth(0).tap();
    await expect(page.locator('[data-event-detail-card]')).toBeVisible();
    const firstTitle = await title(page);
    const afterFirst = await page.evaluate(() => window.scrollY);
    expect(Math.abs(afterFirst - beforeFirst)).toBeLessThan(100);

    const historyTitles = [firstTitle];
    const taps = Math.min(count, 3);
    for (let index = 1; index < taps; index += 1) {
      await page.locator('[data-map-zoom-reset]').tap();
      await singles.nth(index).scrollIntoViewIfNeeded();
      const beforeTap = await page.evaluate(() => window.scrollY);
      await singles.nth(index).tap();
      await expectCameraFinished(page);
      const currentTitle = await title(page);
      expect(currentTitle).not.toBe('');
      expect(currentTitle).not.toBe(historyTitles.at(-1));
      historyTitles.push(currentTitle);
      const afterTap = await page.evaluate(() => window.scrollY);
      expect(Math.abs(afterTap - beforeTap)).toBeLessThan(130);
    }

    for (let index = historyTitles.length - 2; index >= 0; index -= 1) {
      await page.goBack();
      await expect.poll(() => title(page), { timeout: 5000 }).toBe(historyTitles[index]);
    }

    await page.locator('[data-map-zoom-in]').tap();
    await page.waitForTimeout(350);
    await expect.poll(() => title(page)).toBe(firstTitle);
    await page.locator('[data-map-zoom-out]').tap();
    await page.waitForTimeout(350);
    await expect.poll(() => title(page)).toBe(firstTitle);

    await page.locator('[data-range="week"]').tap();
    await expect(page.locator('[data-range="week"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('[data-range="all"]').tap();
    await expect(page.locator('[data-range="all"]')).toHaveAttribute('aria-pressed', 'true');

    await page.locator('[data-map-zoom-reset]').tap();
    const clusters = page.locator('.event-map-pin-group.event-map-cluster');
    if (await clusters.count()) {
      await clusters.first().tap();
      await expect(page.locator('[data-cluster-card]')).toBeVisible();
      await expect(page.locator('.event-map-cluster-event').first()).toBeVisible();
      await page.locator('.event-map-cluster-event').first().tap();
      await expect(page.locator('[data-event-detail-card]')).toBeVisible();
      await expectActionUrls(page);
    }

    await expectNoHorizontalOverflow(page);
    expect(pageErrors).toEqual([]);
  });
});


test.describe('North America regional map navigation', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('the globe keeps state-level pins and drilling into the U.S. updates the navigation path', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-04T18:00:00Z'));
    const fixture = { date: '2026-12-04', promotion: 'Test MMA', country: 'US' };
    await page.route('**/assets/data/event-map-regions-live.json?**', route => route.fulfill({ json: {
      events: [
        { ...fixture, id: 'california-fixture', title: 'California card', city: 'Los Angeles', state: 'CA', latitude: 34.05, longitude: -118.24 },
        { ...fixture, id: 'nebraska-fixture', title: 'Nebraska card', city: 'Lincoln', state: 'NE' },
        { ...fixture, id: 'maine-fixture', title: 'Maine card', city: 'City without coordinates', state: 'ME' }
      ]
    } }));
    const start = new URL(BASE);
    start.searchParams.set('range', 'today');
    const errors = await ready(page, start.toString());
    const pins = page.locator('.event-map-pin-group');
    const ids = () => pins.evaluateAll(groups => groups.flatMap(pin => pin.__data__.events.map(event => event.mapId)).sort());
    const expected = ['california-fixture', 'maine-fixture', 'nebraska-fixture'];
    expect(await ids()).toEqual(expected);
    await expect(page.locator('.event-map-pin-group[data-location-approximate="true"]')).toHaveCount(1);

    const land = page.locator('[data-place-name="United States of America"]');
    await land.scrollIntoViewIfNeeded();
    const inland = await land.evaluate(path => {
      const box = path.getBBox();
      for (const x of [.48, .61, .35, .74, .8]) {
        for (const y of [.42, .57, .31, .7, .8]) {
          const point = new DOMPoint(box.x + box.width * x, box.y + box.height * y).matrixTransform(path.getScreenCTM());
          if (document.elementFromPoint(point.x, point.y) === path) return { x: point.x, y: point.y };
        }
      }
      return null;
    });
    expect(inland).toBeTruthy();
    await page.mouse.click(inland.x, inland.y);
    const location = page.locator('[data-map-location-path]');
    await expect(location.locator('[aria-current="location"]')).toHaveText('United States');
    await expect(page.locator('[data-north-america-country="united-states"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-region="north-america"]')).toHaveAttribute('aria-pressed', 'true');
    expect(await ids()).toEqual(expected);
    expect(new URL(page.url()).searchParams.get('region')).toBe('north-america');
    expect(new URL(page.url()).searchParams.get('country')).toBe('united-states');
    expect(new URL(page.url()).searchParams.get('range')).toBe('today');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(location.locator('[aria-current="location"]')).toHaveText('United States');
    await location.getByRole('button', { name: 'North America' }).click();
    await expect(location.locator('[aria-current="location"]')).toHaveText('North America');
    expect(await page.locator('[data-place-name="Canada"]').evaluate(path => path.getBBox().y)).toBeLessThan(-100);
    expect(errors).toEqual([]);
  });

  test('Central America and Caribbean tabs filter real MMA pins and survive direct links', async ({ page }) => {
    const start = new URL(BASE);
    start.searchParams.set('region', 'north-america');
    start.searchParams.set('subregion', 'central-america');
    start.searchParams.set('range', 'all');
    start.searchParams.set('list', 'map');
    const errors = await ready(page, start.toString(), { expectPins: false });

    const central = page.locator('[data-north-america-subregion="central-america"]');
    const caribbean = page.locator('[data-north-america-subregion="caribbean"]');
    const mainland = page.locator('[data-north-america-subregion="mainland"]');
    const country = page.locator('[data-country-filter]');

    await expect(central).toBeVisible();
    await expect(central).toHaveAttribute('aria-pressed', 'true');
    await expect(country.locator('option[value="costa-rica"]')).toHaveCount(1);
    const countryOptions = country.locator('option:not([value="all"])');
    const availableCountries = () => countryOptions.evaluateAll(options => options.map(option => option.value));
    await expectMapResults(page, await availableCountries());

    await caribbean.click();
    await expect(caribbean).toHaveAttribute('aria-pressed', 'true');
    await expect(country.locator('option[value="trinidad-and-tobago"]')).toHaveCount(1);
    await expect(country.locator('option[value="sint-maarten"]')).toHaveCount(1);
    await expectMapResults(page, await availableCountries());
    expect(new URL(page.url()).searchParams.get('subregion')).toBe('caribbean');

    await page.locator('.event-map-filter-menu > summary').click();
    await country.selectOption('sint-maarten');
    await expectMapResults(page, ['sint-maarten']);
    expect(new URL(page.url()).searchParams.get('country')).toBe('sint-maarten');
    expect(new URL(page.url()).searchParams.get('range')).toBe('all');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-map-loading]')).toBeHidden({ timeout: 30000 });
    await expect(caribbean).toHaveAttribute('aria-pressed', 'true');
    await expect(country).toHaveValue('sint-maarten');
    await expectMapResults(page, ['sint-maarten']);

    await mainland.click();
    await expect(mainland).toHaveAttribute('aria-pressed', 'true');
    await expect(country.locator('option[value="united-states"]')).toHaveCount(1);
    await expect(country.locator('option[value="costa-rica"]')).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    expect(errors).toEqual([]);
  });
});

test('Australia supports state boundaries, state event lists and shareable state links', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-04T10:00:00Z'));
  const event = { date: '2026-12-05', promotion: 'Test MMA', country: 'Australia' };
  await page.route('**/assets/data/event-map-regions-live.json?**', route => route.fulfill({ json: {
    events: [
      { ...event, id: 'sydney-fixture', title: 'Sydney card', city: 'Sydney', state: 'NSW', longitude: 151.209, latitude: -33.87 },
      { ...event, id: 'perth-fixture', title: 'Perth card', city: 'Perth', longitude: 115.86, latitude: -31.95 },
      { ...event, id: 'canberra-fixture', title: 'Canberra card', city: 'Canberra', longitude: 149.13, latitude: -35.28 },
      { ...event, id: 'auckland-fixture', title: 'Auckland card', country: 'New Zealand', city: 'Auckland', longitude: 174.76, latitude: -36.85 }
    ]
  } }));
  const start = new URL(BASE);
  start.searchParams.set('region', 'oceania');
  start.searchParams.set('country', 'australia');
  start.searchParams.set('range', 'all');
  start.searchParams.set('list', 'map');
  const errors = await ready(page, start.toString());
  await expect(page.locator('[data-map-svg] [data-state]')).toHaveCount(8);
  const results = page.locator('.event-map-result');
  await expect(results).toHaveCount(3);
  await page.locator('[data-map-svg] [data-state="nsw"]').click();
  await expect(results).toHaveCount(1);
  await expect(results.first()).toContainText('Sydney card');
  await expect(page.locator('[data-cluster-title]')).toHaveText('New South Wales');
  expect(new URL(page.url()).searchParams.get('state')).toBe('nsw');
  const location = page.locator('[data-map-location-path]');
  await expect(location.locator('[aria-current="location"]')).toHaveText('New South Wales');
  await page.locator('[data-australia-state="act"]').click();
  await expect(results).toHaveCount(1);
  await expect(results.first()).toContainText('Canberra card');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(location.locator('[aria-current="location"]')).toHaveText('Australian Capital Territory');
  await expect(results.first()).toContainText('Canberra card');
  await page.goBack();
  await expect(location.locator('[aria-current="location"]')).toHaveText('New South Wales');
  await location.getByRole('button', { name: 'Australia', exact: true }).click();
  await expect(results).toHaveCount(3);
  expect(new URL(page.url()).searchParams.has('state')).toBe(false);
  expect(errors).toEqual([]);
});


test.describe('Event Map discovery and view options', () => {
  const date = '2026-12-05';
  const source = 'https://www.ufc.com/event/test-riyadh';
  const common = { date, promotion: 'UFC', official_url: source };
  const events = [
    { ...common, id: 'legacy-riyadh', title: 'Old matchup', country: 'Saudi Arabia',
      city: 'Riyadh', venue: 'The Venue', latitude: 24.71, longitude: 46.67 },
    { ...common, id: 'current-riyadh', title: 'Current matchup', venue: 'Venue TBA',
      official_url: source + '?campaign=fixture', sections: [{ title: 'Main Card', time: '1:00 PM ET',
        bouts: [{ label: 'Main Event', fighters: [{ name: 'New fighter' }, { name: 'Opponent' }] }] }] },
    { date, id: 'chicago', promotion: 'Regional MMA', title: 'Chicago card', country: 'US',
      city: 'Chicago', state: 'IL', latitude: 41.88, longitude: -87.63 },
    { date, id: 'cleveland', promotion: 'Regional MMA', title: 'Cleveland card', country: 'US',
      city: 'Cleveland', state: 'OH', latitude: 41.50, longitude: -81.69 }
  ];
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-04T18:00:00Z'));
    await page.route('**/assets/data/event-map-regions-live.json?**', route => route.fulfill({ json: {
      events, viewing: { 'current-riyadh': { date, url: 'https://www.paramountplus.com/shows/ufc/', provider: 'Paramount+' } }
    } }));
  });

  test('world projections, geographic defaults and legacy links use the same event records', async ({ page }) => {
    await ready(page);
    const projection = page.locator('[data-event-map]');
    await page.locator('button[data-projection="flat"]').click();
    await expect(projection).toHaveAttribute('data-projection', 'flat');
    await expect(page.locator('.event-map-pin-group').first()).toBeVisible();
    await expect(page.locator('.event-map-result')).toHaveCount(3);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('button[data-projection="flat"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('[data-region="north-america"]').click();
    await page.locator('[data-north-america-country="united-states"]').click();
    await expect(page.locator('[data-event-list-scope="map"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.event-map-result')).toHaveCount(2);
    await page.locator('[data-state-filter]').selectOption('IL');
    await expect(page.locator('[aria-current="location"]')).toHaveText('Illinois');
    await expect(page.locator('.event-map-result')).toHaveCount(1);
    await page.locator('[data-region="world"]').click();
    await expect(page.locator('button[data-projection="flat"]')).toHaveAttribute('aria-pressed', 'true');

    const direct = new URL(BASE);
    direct.searchParams.set('event', 'legacy-riyadh');
    direct.searchParams.set('q', 'Old matchup');
    await ready(page, direct.toString());
    await expect(page.locator('[data-detail-title]')).toHaveText('Current matchup');
    await expect(page.locator('[data-detail-location]')).toHaveText('Riyadh, Saudi Arabia');
    await expect(page.locator('[data-detail-watch]')).toBeVisible();
    const calendar = await page.locator('[data-detail-calendar]').evaluate(async link => (await fetch(link.href)).text());
    expect(calendar).toContain('DTSTART:20261205T180000Z');
    expect(new URL(page.url()).searchParams.get('event')).toBe('current-riyadh');
  });

  test('nearby filters and mobile card selection preserve the results list', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
      geolocation: { latitude: 41.88, longitude: -87.63 }, permissions: ['geolocation'], timezoneId: 'America/Chicago' });
    try {
      const page = await context.newPage();
      await page.clock.setFixedTime(new Date('2026-12-04T18:00:00Z'));
      await page.route('**/assets/data/event-map-regions-live.json?**', route => route.fulfill({ json: { events } }));
      await ready(page);
      await page.locator('[data-event-search]').fill('Cleveland');
      await expect(page.locator('[data-map-view="events"]')).toHaveAttribute('aria-pressed', 'true');
      const cleveland = page.locator('[data-event-id="cleveland"]');
      await expect(cleveland).toBeVisible();
      await cleveland.tap();
      await expect(page.locator('[data-detail-title]')).toHaveText('Cleveland card');
      await page.locator('[data-map-close-detail]').tap();
      await expect(cleveland).toBeFocused();
      await expect(page.locator('[data-map-view="events"]')).toHaveAttribute('aria-pressed', 'true');
      await page.locator('[data-near-me]').tap();
      await expect(page.locator('.event-map-result')).toHaveCount(0);
      await expect(page.locator('[data-near-status]')).toHaveText('No events within 250 mi for these filters');
      await page.locator('[data-radius-filter]').selectOption('500');
      await expect(page.locator('.event-map-result')).toHaveCount(1);
      await expect(page.locator('[data-near-status]')).toContainText('1 event within 500 mi');
    } finally {
      await context.close();
    }
  });

  test('search and event details work when the map CDN is unavailable', async ({ page }) => {
    await page.route('https://cdn.jsdelivr.net/**', route => route.abort());
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-map-loading]')).toContainText('Map unavailable');
    await expect(page.locator('.event-map-result')).toHaveCount(3);
    await page.locator('[data-event-search]').fill('Chicago');
    await page.locator('.event-map-result').click();
    await expect(page.locator('[data-detail-title]')).toHaveText('Chicago card');
  });
});
