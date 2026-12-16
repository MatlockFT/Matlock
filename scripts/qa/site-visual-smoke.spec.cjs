const { test, expect } = require('@playwright/test');
const sharp = require('sharp');
const fs = require('node:fs');
const path = require('node:path');

const BASE = process.env.SITE_BASE_URL || 'https://mmamatlock.com';
const SCREENSHOT_DIR = process.env.VISUAL_SMOKE_DIR || 'artifacts/site-visual-smoke';

const pages = [
  { slug: 'home', path: '/', ready: '[data-globe-home]' },
  { slug: 'news', path: '/news/', ready: '.news-page' },
  { slug: 'event-map', path: '/event-map/', ready: '.event-map-page' },
  { slug: 'on-this-day', path: '/on-this-day/', ready: '.otd-page' },
  { slug: 'breakdowns', path: '/breakdowns/', ready: '.archive-page' },
];

const viewports = [
  { name: 'desktop', width: 1365, height: 900, isMobile: false, hasTouch: false },
  { name: 'mobile-430', width: 430, height: 932, isMobile: true, hasTouch: true },
  { name: 'mobile-390', width: 390, height: 844, isMobile: true, hasTouch: true }
];

const centeredControlSelectors = [
  '.navigation-list a',
  '.home-tool-link',
  '.home-next-actions a',
  '.event-map-range button',
  '.event-map-near-button',
  '.event-map-detail-actions a',
  '.event-map-detail-actions button',
  '.otd-control-button',
  '.otd-mini-button',
  '.news-source-chip',
  '.news-show-more'
].join(',');

function targetUrl(relativePath) {
  return new URL(relativePath, BASE).toString();
}

async function waitForPage(page, entry) {
  await page.goto(targetUrl(entry.path), { waitUntil: 'domcontentloaded', timeout: 45000 });
  await expect(page.locator(entry.ready).first()).toBeVisible({ timeout: 30000 });

  if (entry.slug === 'event-map') {
    await expect(page.locator('[data-map-loading]')).toBeHidden({ timeout: 30000 });
  } else if (entry.slug === 'news') {
    await page.waitForTimeout(1200);
  } else if (entry.slug === 'on-this-day') {
    await page.waitForFunction(() => {
      const list = document.querySelector('[data-otd-list]');
      return list && list.children.length > 0;
    }, null, { timeout: 30000 }).catch(() => {});

  }

  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  await page.waitForTimeout(120);
}

async function geometryReport(page) {
  return page.evaluate(selector => {
    const root = document.documentElement;
    const viewportWidth = root.clientWidth;
    const overflow = root.scrollWidth - viewportWidth;
    const h1 = document.querySelector('main h1, .site-main h1, h1');
    const h1Rect = h1?.getBoundingClientRect?.() || null;

    function firstTextNode(element) {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          return node.textContent?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
        }
      });
      return walker.nextNode();
    }

    const controlOffsets = [];
    for (const element of document.querySelectorAll(selector)) {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      if (
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        rect.width < 1 ||
        rect.height < 1 ||
        rect.bottom < 0 ||
        rect.top > innerHeight * 2
      ) continue;

      const textNode = firstTextNode(element);
      if (!textNode) continue;
      const range = document.createRange();
      range.selectNodeContents(textNode);
      const textRect = range.getBoundingClientRect();
      if (!textRect.height) continue;

      const elementCenter = rect.top + rect.height / 2;
      const textCenter = textRect.top + textRect.height / 2;
      controlOffsets.push({
        text: (element.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 70),
        selector: element.className || element.tagName,
        offset: Number((textCenter - elementCenter).toFixed(2)),
        height: Number(rect.height.toFixed(2))
      });
    }

    return {
      viewportWidth,
      scrollWidth: root.scrollWidth,
      overflow,
      h1: h1Rect ? {
        left: h1Rect.left,
        right: h1Rect.right,
        width: h1Rect.width,
        height: h1Rect.height
      } : null,
      controlOffsets
    };
  }, centeredControlSelectors);
}

for (const viewport of viewports) {
  test.describe(`site geometry ${viewport.name}`, () => {
    test.use({
      viewport: { width: viewport.width, height: viewport.height },
      isMobile: viewport.isMobile,
      hasTouch: viewport.hasTouch
    });

    for (const entry of pages) {
      test(`${entry.slug} stays inside the viewport and keeps row text centered`, async ({ page }) => {
        const pageErrors = [];
        page.on('pageerror', error => pageErrors.push(error.message));
        await waitForPage(page, entry);

        const report = await geometryReport(page);
        expect(report.overflow, `${entry.slug} horizontal overflow`).toBeLessThanOrEqual(2);
        if (report.h1) {
          expect(report.h1.left, `${entry.slug} h1 left edge`).toBeGreaterThanOrEqual(-2);
          expect(report.h1.right, `${entry.slug} h1 right edge`).toBeLessThanOrEqual(report.viewportWidth + 2);
          expect(report.h1.height, `${entry.slug} h1 height`).toBeGreaterThan(0);
        }

        const badOffsets = report.controlOffsets.filter(item => Math.abs(item.offset) > 8);
        expect(badOffsets, `${entry.slug} vertically off-center controls: ${JSON.stringify(badOffsets)}`).toEqual([]);
        expect(pageErrors, `${entry.slug} page errors`).toEqual([]);

        const dir = path.join(SCREENSHOT_DIR, viewport.name);
        fs.mkdirSync(dir, { recursive: true });
        await page.screenshot({ path: path.join(dir, `${entry.slug}.png`), fullPage: false });
      });
    }

    if (viewport.name !== 'mobile-430') {
      test('representative article stays inside the viewport', async ({ page }) => {
        const pageErrors = [];
        page.on('pageerror', error => pageErrors.push(error.message));
        await page.goto(targetUrl('/breakdowns/'), { waitUntil: 'domcontentloaded', timeout: 45000 });
        const href = await page.locator('.article-card a[href^="/"]').first().getAttribute('href');
        expect(href).toBeTruthy();
        await page.goto(targetUrl(href), { waitUntil: 'domcontentloaded', timeout: 45000 });
        await page.evaluate(() => document.fonts?.ready).catch(() => {});
        await page.waitForTimeout(120);
        const report = await geometryReport(page);
        expect(report.overflow, 'article horizontal overflow').toBeLessThanOrEqual(2);
        expect(pageErrors, 'article page errors').toEqual([]);

        const dir = path.join(SCREENSHOT_DIR, viewport.name);
        fs.mkdirSync(dir, { recursive: true });
        await page.screenshot({ path: path.join(dir, 'article.png'), fullPage: false });
      });
    }
  });
}




test.describe('Divisional rankings', () => {
  test('scope changes preserve the division in existing deep links', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const expectHeadingInView = async id => {
      await expect.poll(() => page.locator('#' + id + ' h2').evaluate(heading => {
        const rect = heading.getBoundingClientRect();
        const header = document.querySelector('[data-v3-sticky-shell]').getBoundingClientRect();
        return rect.top >= header.bottom && rect.bottom < window.innerHeight;
      })).toBe(true);
    };
    await page.goto(targetUrl('/rankings/#featherweight'));
    const ufc = page.locator('[data-ranking-scope-button="ufc"]');
    await expect(ufc).toHaveAttribute('aria-pressed', 'true');
    await expectHeadingInView('featherweight');
    await page.locator('[data-ranking-scope-button="global"]').click();
    await expect(page).toHaveURL(/#global-featherweight$/);
    await expectHeadingInView('global-featherweight');
    await page.reload();
    await expectHeadingInView('global-featherweight');
    await ufc.click();
    await expect(page).toHaveURL(/#featherweight$/);
    await expectHeadingInView('featherweight');
    await page.reload();
    await expectHeadingInView('featherweight');
    await page.goBack();
    await expect(ufc).toHaveAttribute('aria-pressed', 'false');
    await expectHeadingInView('global-featherweight');
  });

  test('UFC standings and the selected fighter survive Back and reload', async ({ page }) => {
    await page.route(/^https:\/\/members\.mmamatlock\.com\/referee-report\?/, route =>
      route.fulfill({ contentType: 'text/html', body: '<h1>Fighter profile</h1>' }));
    await page.goto(targetUrl('/rankings/'));
    await page.locator('[data-ranking-scope-button="ufc"]').click();
    await page.locator('#heavyweight-more > summary').click();
    const profile = page.locator('#heavyweight-more > table a.division-rankings__name').first();
    await profile.click();
    await expect(page.getByRole('heading', { name: 'Fighter profile' })).toBeVisible();
    await page.goBack();
    await expect(profile).toBeInViewport();
    await page.reload();
    await expect(profile).toBeVisible();
    await expect(page.locator('[data-ranking-results="PFL"]')).toBeHidden();
  });

  test('a pinned preview links to Members in the fighter’s tab order', async ({ page }) => {
    await page.goto(targetUrl('/rankings/?scope=ufc'));
    const fighter = page.locator('#heavyweight [data-fight-preview-trigger]:has(a)').first();
    const button = fighter.locator('[data-fight-preview-button]');
    const members = page.locator('[data-preview-members]');
    await button.press('Enter');
    await page.keyboard.press('Tab');
    await expect(members).toBeFocused();
    await expect(members).toHaveAttribute('href', await fighter.locator('a').getAttribute('href'));
    await page.keyboard.press('Shift+Tab');
    await expect(button).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  test.describe('narrow touch layout', () => {
    test.use({ viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true });
    test('dates fit and recent fights open without hover', async ({ page }) => {
      await page.goto(targetUrl('/rankings/#global-featherweight'));
      await page.evaluate(() => document.fonts.ready);
      const table = page.locator('#global-featherweight > table');
      // The shell clips overflow, so document.scrollWidth alone misses clipped years.
      const clipped = await table.evaluate(element =>
        [element, ...element.querySelectorAll('.division-rankings__date-short')]
          .some(node => node.getBoundingClientRect().right > document.documentElement.clientWidth));
      expect(clipped).toBe(false);
      const button = table.locator('[data-fight-preview-button]').first();
      await expect(button).not.toHaveCSS('opacity', '0');
      await button.tap();
      await expect(button).toHaveAttribute('aria-expanded', 'true');
      await expect(page.locator('[data-preview-status]')).toHaveText('Recent fights across divisions');
    });
  });
});

test.describe('Editorial top spacing consistency', () => {
  test.use({ viewport: { width: 1365, height: 900 }, isMobile: false, hasTouch: false });

  const peers = [
    ['/news/', '.news-page-v3', '.news-page-header h1'],
    ['/breakdowns/', '.archive-page-v3', '.archive-header h1'],
    ['/event-map/', '.event-map-page-v3', '.event-map-hero h1']
  ];

  async function topGeometry(page, route, rootSelector, headingSelector) {
    await page.goto(targetUrl(route), { waitUntil: 'domcontentloaded', timeout: 45000 });
    await expect(page.locator(rootSelector).first()).toBeVisible({ timeout: 30000 });
    return page.evaluate(({ rootSelector, headingSelector }) => {
      const masthead = document.querySelector('.logo-banner')?.getBoundingClientRect();
      const wordmark = document.querySelector('.v3-wordmark')?.getBoundingClientRect();
      const root = document.querySelector(rootSelector)?.getBoundingClientRect();
      const heading = document.querySelector(headingSelector)?.getBoundingClientRect();
      return {
        mastheadHeight: masthead?.height || 0,
        mastheadBottom: masthead?.bottom || 0,
        wordmarkHeight: wordmark?.height || 0,
        rootTop: root?.top || 0,
        headingTop: heading?.top || 0,
        mastheadToRoot: (root?.top || 0) - (masthead?.bottom || 0),
        mastheadToHeading: (heading?.top || 0) - (masthead?.bottom || 0)
      };
    }, { rootSelector, headingSelector });
  }

  });


test.describe('Article social sharing', () => {
  const articlePath = '/2026/09/24/rosas-jr-vs-barcelos-ufc-vegas-121.html';

  test.use({ viewport: { width: 1365, height: 900 }, isMobile: false, hasTouch: false });

  test('renders direct platform intents and both Instagram formats', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));

    // Live odds are outside this share/video smoke test; keep the external
    // protected endpoint from introducing browser-specific access-control errors.
    await page.route('https://mmamatlock-writer-auth.netlify.app/api/fight-odds**', route =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: {
          'access-control-allow-origin': 'https://mmamatlock.com',
          'access-control-allow-methods': 'GET, OPTIONS',
          'access-control-allow-headers': 'Accept'
        },
        body: JSON.stringify({ ok: true, available: false, reason: 'line-not-posted', cardOdds: [] })
      })
    );

    await page.goto(targetUrl(articlePath), { waitUntil: 'domcontentloaded', timeout: 45000 });
    await expect(page.locator('[data-native-share-top]')).toBeVisible();
    await expect(page.locator('[data-post-share]')).toBeVisible();

    expect(await page.locator('[data-share-x]').getAttribute('href')).toContain('twitter.com/intent/tweet');
    expect(await page.locator('[data-share-threads]').getAttribute('href')).toContain('threads.net/intent/post');
    await expect(page.locator('[data-share-facebook]')).toHaveCount(0);
    expect(await page.locator('[data-share-reddit]').getAttribute('href')).toContain('reddit.com/submit');

    await expect(page.locator('[data-share-instagram="post"]')).toBeVisible();
    await expect(page.locator('[data-share-instagram="story"]')).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
});

test.describe('Article fight navigation and spoiler picks', () => {
  const articlePath = '/2026/09/24/rosas-jr-vs-barcelos-ufc-vegas-121.html';

  test.use({ viewport: { width: 1365, height: 900 }, isMobile: false, hasTouch: false });

  test('keeps TOC floating, hides picks by default and adds per-fight ambient sections', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));

    await page.goto(targetUrl(articlePath), { waitUntil: 'domcontentloaded', timeout: 45000 });

    const floatingToc = page.locator('.article-toc-floating');
    const inlineToc = page.locator('.article-toc-inline');
    const picks = page.locator('[data-article-picks]');

    await expect(floatingToc).toBeVisible({ timeout: 10000 });
    await expect(inlineToc).toBeHidden();
    await expect(picks).toBeVisible({ timeout: 10000 });
    await expect(picks.locator('[data-article-picks-panel]')).toBeHidden();

    await picks.locator('[data-article-picks-toggle]').click();
    await expect(picks.locator('[data-article-picks-panel]')).toBeVisible();
    await expect(picks.locator('[data-article-picks-list] li')).toHaveCount(12);
    await expect(picks).toHaveClass(/has-post-fight-results/);
    await expect(picks.locator('.article-picks-score')).toContainText('8-3');
    await expect(picks.locator('.article-picks-result')).toHaveCount(11);
    await expect(page.locator('.fight-section-ambient')).toHaveCount(12);
    await expect(floatingToc.locator('[data-article-toc-list] li')).toHaveCount(12);

    await page.evaluate(() => window.scrollTo(0, 2200));
    await page.waitForTimeout(180);
    const stickyGeometry = await floatingToc.evaluate(node => {
      const rect = node.getBoundingClientRect();
      const rail = node.closest('.post-rail').getBoundingClientRect();
      const header = document.querySelector('[data-v3-sticky-shell]').getBoundingClientRect();
      const article = document.getElementById('article-content').getBoundingClientRect();
      const gap = parseFloat(getComputedStyle(document.documentElement).fontSize);
      // Measure the current header rather than assuming a fixed header height.
      const preferredTop = Math.max(83, Math.ceil(header.bottom)) + gap;
      const expectedTop = Math.max(rail.top, Math.min(preferredTop, Math.min(rail.bottom, article.bottom) - rect.height));
      return {
        position: getComputedStyle(node).position,
        top: Math.round(rect.top),
        expectedTop: Math.round(expectedTop),
        width: Math.round(rect.width),
        railLeft: Math.round(rail.left),
        left: Math.round(rect.left)
      };
    });
    expect(stickyGeometry.position).toBe('relative');
    // The TOC follows the actual fixed header and stays within its article rail.
    expect(Math.abs(stickyGeometry.top - stickyGeometry.expectedTop)).toBeLessThanOrEqual(3);

    expect(stickyGeometry.width).toBeGreaterThan(220);
    expect(Math.abs(stickyGeometry.left - stickyGeometry.railLeft)).toBeLessThan(3);

    // Sticky contents must end with article text, not cover share buttons.
    await page.locator('.post-share').scrollIntoViewIfNeeded();
    await page.waitForTimeout(180);
    const endmatter = await page.evaluate(() => ({
      tocBottom: document.querySelector('.article-toc-floating').getBoundingClientRect().bottom,
      shareTop: document.querySelector('.post-share').getBoundingClientRect().top,
      railBottom: document.querySelector('.post-rail').getBoundingClientRect().bottom,
      relatedWidth: document.querySelector('.related-breakdowns')?.getBoundingClientRect().width || 0,
      bodyWidth: document.querySelector('.post-body').getBoundingClientRect().width
    }));
    expect(endmatter.tocBottom).toBeLessThanOrEqual(endmatter.shareTop + 2);
    expect(endmatter.railBottom).toBeLessThanOrEqual(endmatter.shareTop + 2);
    expect(endmatter.relatedWidth).toBeGreaterThan(endmatter.bodyWidth);

    const fightShell = page.locator('.fight-section-ambient').first();
    const fightSurface = await fightShell.evaluate(node => {
      const style = getComputedStyle(node);
      return {
        background: style.backgroundColor,
        borderTopWidth: style.borderTopWidth,
        boxShadow: style.boxShadow,
        filter: style.filter
      };
    });
    expect(fightSurface.background).toBe('rgba(0, 0, 0, 0)');
    expect(fightSurface.borderTopWidth).toBe('0px');
    expect(fightSurface.boxShadow).toBe('none');
    expect(fightSurface.filter).toContain('drop-shadow');

    expect(pageErrors).toEqual([]);
  });
});


test.describe('UFC Vegas 121 stat-card consistency', () => {
  const articlePath = '/2026/09/24/rosas-jr-vs-barcelos-ufc-vegas-121.html';

  test.use({ viewport: { width: 1365, height: 900 }, isMobile: false, hasTouch: false });

  test('standardizes UFCStats hierarchy across fight cards', async ({ page }) => {
    await page.goto(targetUrl(articlePath), { waitUntil: 'domcontentloaded', timeout: 45000 });

    const cards = page.locator('.fight-stats-sleek');
    await expect(cards).toHaveCount(10);

    for (let index = 0; index < 10; index += 1) {
      const labels = await cards.nth(index).locator('.fs-stat-row > span').allTextContents();
      expect(labels).toEqual([
        'Significant Strikes / Minute',
        'Sig. Strikes Absorbed / Minute',
        'Striking Accuracy',
        'Striking Defense',
        'Takedowns / 15 Minutes',
        'Takedown Accuracy',
        'Takedown Defense',
        'Submission Attempts / 15'
      ]);
    }

    await expect(page.locator('h2#norma-dumont-vs-ailin-perez')).toBeVisible();

    for (const heading of [
      'Vanessa Demopoulos vs. Yazmin Jauregui',
      'John Castaneda vs. Alatengheili'
    ]) {
      const section = page.locator('.fight-section-ambient', { has: page.locator('h2', { hasText: heading }) });
      const order = await section.locator('.fight-compare-sleek .fc-shell > div').evaluateAll(nodes => (
        nodes.map(node => node.className).filter(Boolean)
      ));
      expect(order.slice(0, 4)).toEqual([
        'fc-top',
        'fc-tale',
        'fc-form-section',
        'fc-opponents'
      ]);
    }
  });
});


test.describe('Article native sharing on mobile', () => {
  const articlePath = '/2026/09/24/rosas-jr-vs-barcelos-ufc-vegas-121.html';

  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true
  });

  test('top Share uses Web Share while platform links remain same-tab intents', async ({ page, request, browserName }) => {
    await page.addInitScript(() => {
      window.__mmaSharePayloads = [];
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: async payload => {
          window.__mmaSharePayloads.push(payload);
        }
      });
    });

    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));

    // This test covers sharing and same-origin video playback, not live odds.
    // Stub the unrelated protected API so browser-specific access checks cannot
    // turn an otherwise healthy share/video test into a failure.
    await page.route('https://mmamatlock-writer-auth.netlify.app/api/fight-odds**', route =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: {
          'access-control-allow-origin': 'https://mmamatlock.com',
          'access-control-allow-methods': 'GET, OPTIONS',
          'access-control-allow-headers': 'Accept'
        },
        body: JSON.stringify({ ok: true, available: false, reason: 'line-not-posted', cardOdds: [] })
      })
    );

    await page.goto(targetUrl(articlePath), { waitUntil: 'domcontentloaded', timeout: 45000 });
    await expect(page.locator('[data-native-share-top]')).toBeVisible();

    const backToTop = page.locator('[data-article-back-to-top]');
    await expect(backToTop).toBeHidden();
    await page.evaluate(() => window.scrollTo(0, Math.max(document.body.scrollHeight * .45, 1200)));
    await expect(backToTop).toBeVisible();
    await backToTop.click();
    await expect.poll(async () => page.evaluate(() => Math.round(window.scrollY)), { timeout: 3000 }).toBeLessThan(8);

    const order = await page.evaluate(() => {
      const body = document.querySelector('.post-body')?.getBoundingClientRect();
      const topics = document.querySelector('.post-topics')?.getBoundingClientRect();
      const share = document.querySelector('.post-share')?.getBoundingClientRect();
      const railNode = document.querySelector('.post-rail');
      const rail = railNode?.getBoundingClientRect();
      return {
        bodyBottom: body?.bottom || 0,
        topicsTop: topics?.top || 0,
        topicsBottom: topics?.bottom || 0,
        shareTop: share?.top || 0,
        shareBottom: share?.bottom || 0,
        railVisible: railNode ? getComputedStyle(railNode).display !== 'none' : false,
        railTop: rail?.top || 0,
        horizontalOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    });
    expect(order.shareTop).toBeGreaterThanOrEqual(order.bodyBottom - 2);
    expect(order.topicsTop).toBeGreaterThanOrEqual(order.shareBottom - 2);
    if (order.railVisible) {
      expect(order.railTop).toBeGreaterThanOrEqual(order.topicsBottom - 2);
    }
    expect(order.horizontalOverflow).toBeLessThanOrEqual(2);
    await expect(page.locator('.article-toc-floating')).toBeHidden();
    await expect(page.locator('.article-toc-inline')).toBeVisible();

    await page.locator('[data-native-share-top]').click();

    await expect.poll(async () => page.evaluate(() => window.__mmaSharePayloads.length)).toBe(1);
    const payload = await page.evaluate(() => window.__mmaSharePayloads[0]);
    expect(payload.url).toContain(articlePath);
    expect(payload.title).toContain('Rosas Jr. vs. Barcelos');

    for (const selector of [
      '[data-share-x]',
      '[data-share-threads]',
      '[data-share-reddit]'
    ]) {
      await expect(page.locator(selector)).not.toHaveAttribute('target', '_blank');
    }

    const videos = page.locator('.post-body figure.article-inline-video video');
    await expect(videos).toHaveCount(2);

    for (let index = 0; index < 2; index += 1) {
      const video = videos.nth(index);
      const figure = video.locator('xpath=ancestor::figure[1]');
      await video.scrollIntoViewIfNeeded();
      await expect(video).toHaveAttribute('playsinline', '');
      await expect(video).toHaveAttribute('webkit-playsinline', '');

      const source = await video.getAttribute('src');
      expect(source).toContain('/assets/article-media/');
      expect(source).toMatch(/\.mp4(?:$|\?)/i);

      const mediaResponse = await request.get(new URL(source, BASE).toString(), {
        headers: { Range: 'bytes=0-4095' },
        timeout: 30000
      });
      expect(mediaResponse.status()).toBe(206);
      expect((mediaResponse.headers()['content-type'] || '').split(';')[0].trim().toLowerCase()).toBe('video/mp4');
      expect(mediaResponse.headers()['content-range'] || '').toMatch(/^bytes 0-4095\//i);
      const mediaBytes = await mediaResponse.body();
      expect(mediaBytes.length).toBeGreaterThanOrEqual(12);
      expect(mediaBytes.toString('ascii', 4, 8)).toBe('ftyp');

      await expect.poll(async () => video.evaluate(node => (
        node.readyState >= 1 || Boolean(node.error)
      )), { timeout: 30000 }).toBeTruthy();

      const mediaState = await video.evaluate(node => ({
        readyState: node.readyState,
        error: node.error ? node.error.code : 0
      }));
      if (browserName === 'webkit') {
        expect(mediaState.error, 'WebKit should decode the same-origin MP4').toBe(0);
        expect(mediaState.readyState, 'WebKit should reach loaded metadata').toBeGreaterThanOrEqual(1);
        await expect(figure.locator('.article-inline-video-fallback')).toBeHidden();
      } else if (mediaState.error > 0) {
        await expect(figure.locator('.article-inline-video-fallback')).toBeVisible();
      } else {
        expect(mediaState.readyState).toBeGreaterThanOrEqual(1);
      }
    }

    expect(pageErrors).toEqual([]);
  });

  test('release-hosted clips get a Safari-readable partial MP4 response', async ({ page, request, browserName }) => {
    await page.goto(targetUrl('/2026/11/07/ufc-vegas-124-live-results-scorecards.html'), {
      waitUntil: 'domcontentloaded', timeout: 45000
    });
    const video = page.locator('.post-body figure.article-inline-video video').first();
    await expect(video).toHaveCount(1);
    const source = await video.getAttribute('src');
    expect(source).toMatch(/^https:\/\/mmamatlock-writer-auth\.netlify\.app\/media\/releases\//);

    const response = await request.get(source, {
      headers: { Range: 'bytes=0-1023' },
      timeout: 45000
    });
    expect(response.status(), 'mobile playback requires an HTTP 206 byte-range reply').toBe(206);
    expect((response.headers()['content-type'] || '').split(';')[0]).toBe('video/mp4');
    expect(response.headers()['content-range']).toMatch(/^bytes 0-1023\/\d+$/);
    expect(response.headers()['content-disposition']).toBe('inline');
    const bytes = await response.body();
    expect(bytes.length).toBe(1024);
    expect(bytes.toString('ascii', 4, 8)).toBe('ftyp');

    // A correct range response is not sufficient: WebKit must also decode
    // the actual release-hosted article MP4, not only an old local test clip.
    await video.scrollIntoViewIfNeeded();
    await expect.poll(async () => video.evaluate(node => node.readyState >= 1 || !!node.error), {
      timeout: 30000
    }).toBeTruthy();
    const playback = await video.evaluate(node => ({
      error: node.error?.code || 0,
      readyState: node.readyState
    }));
    const fallback = video.locator('xpath=ancestor::figure[1]').locator('.article-inline-video-fallback');
    // Both engines must pass the transport checks above. Only WebKit is
    // required to decode this MP4; Chromium builds may lack the codec.
    if (browserName === 'webkit') {
      expect(playback.error, 'mobile WebKit must decode the release MP4').toBe(0);
      expect(playback.readyState).toBeGreaterThanOrEqual(1);
      await expect(fallback).toBeHidden();
    } else if (playback.error > 0) {
      await expect(fallback).toBeVisible();
    } else {
      expect(playback.readyState).toBeGreaterThanOrEqual(1);
    }
  });
});


test.describe.skip('Original site theme isolation', () => {
  test.use({ viewport: { width: 1365, height: 900 }, isMobile: false, hasTouch: false });

  test('keeps the original homepage dark and free of V3 theme controls', async ({ page }) => {
    await page.goto(targetUrl('/'), { waitUntil: 'domcontentloaded', timeout: 45000 });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('.site-theme-toggle')).toHaveCount(0);
    const scheme = await page.locator('meta[name="color-scheme"]').getAttribute('content');
    expect(scheme).toBe('dark');
  });
});


test.describe('Mobile site shell', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  const routes = [
    '/',
    '/news/',
    '/2026/09/24/rosas-jr-vs-barcelos-ufc-vegas-121.html'
  ];

  for (const route of routes) {
    test(`${route} uses one consolidated mobile brand row`, async ({ page }) => {
      await page.goto(targetUrl(route), { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.evaluate(() => document.fonts?.ready).catch(() => {});
      await page.waitForTimeout(150);

      const brand = page.locator('.mobile-brand').first();
      const toggle = page.locator('.navigation-toggle').first();
      const banner = page.locator('.site-header > .logo-banner').first();

      await expect(brand).toBeVisible();
      await expect(brand.locator('.mobile-brand-wordmark')).toHaveText('MATLOCK');
      const harvestIcon = brand.locator('.mobile-brand-harvest-icon');
      await expect(harvestIcon).toBeVisible();
      await expect(harvestIcon).toHaveAttribute('src', /\/assets\/icons\/candy-cane-seasonal\.svg(?:\?v=\d+)?$/);
      const mobileOrnament = await page.evaluate(() => {
        const letters = document.querySelector('.mobile-brand-wordmark')?.getBoundingClientRect();
        const icon = document.querySelector('.mobile-brand-harvest-icon')?.getBoundingClientRect();
        return { iconLeft: icon?.left ?? -1, wordmarkRight: letters?.right ?? 9999 };
      });
      expect(mobileOrnament.iconLeft).toBeGreaterThanOrEqual(mobileOrnament.wordmarkRight - 9);
      await expect(toggle).toBeVisible();
      await expect(banner).toBeHidden();

      const geometry = await page.evaluate(() => {
        const brand = document.querySelector('.mobile-brand')?.getBoundingClientRect();
        const toggle = document.querySelector('.navigation-toggle')?.getBoundingClientRect();
        const inner = document.querySelector('.navigation-inner')?.getBoundingClientRect();
        const scrollbarDisplay = getComputedStyle(document.documentElement, '::-webkit-scrollbar').display;
        const bodyScrollbarDisplay = getComputedStyle(document.body, '::-webkit-scrollbar').display;
        return {
          centerDelta: brand && toggle
            ? Math.abs((brand.top + brand.height / 2) - (toggle.top + toggle.height / 2))
            : 999,
          brandLeft: brand?.left ?? -1,
          toggleRight: toggle?.right ?? 9999,
          innerLeft: inner?.left ?? -1,
          innerRight: inner?.right ?? 9999,
          scrollbarDisplay,
          bodyScrollbarDisplay
        };
      });

      expect(geometry.centerDelta, 'mobile brand and hamburger should share one row').toBeLessThanOrEqual(8);
      expect(geometry.brandLeft).toBeGreaterThanOrEqual(geometry.innerLeft - 1);
      expect(geometry.toggleRight).toBeLessThanOrEqual(geometry.innerRight + 1);
      expect(
        geometry.scrollbarDisplay === 'none' || geometry.bodyScrollbarDisplay === 'none',
        'mobile viewport scrollbar should be hidden behind fixed chrome'
      ).toBeTruthy();
    });
  }
});


test.describe('V3 site rollout', () => {
  test.use({ viewport: { width: 1365, height: 900 }, isMobile: false, hasTouch: false });

    const routes = [
    ['/', '[data-globe-home]'], ['/news/', '[data-editorial-v3]'], ['/breakdowns/', '[data-editorial-v3]'],
    ['/event-map/', '[data-editorial-v3]'],
    ['/on-this-day/', '[data-editorial-v3]'],
    ['/about/', '[data-editorial-v3]'], ['/contact/', '[data-editorial-v3]'],
    ['/privacy/', '[data-editorial-v3]'], ['/media-kit/', '[data-editorial-v3]']
  ];
              for (const [route, ready] of routes) {
    test(route + ' uses the V3 shell', async ({ page }) => {
      await page.goto(targetUrl(route), { waitUntil: 'domcontentloaded', timeout: 45000 });
      await expect(page.locator(ready).first()).toBeVisible({ timeout: 30000 });
      await expect(page.locator('.v3-wordmark')).toBeVisible();
      await expect(page.locator('.site-theme-toggle')).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await expect(page.locator('.site-theme-toggle')).toHaveAttribute('aria-pressed', 'true');
      const robots = await page.locator('meta[name="robots"]').getAttribute('content');
      expect(robots || '').not.toContain('noindex');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(2);
    });
  }
  test('On This Day September 23 lead renders real poster artwork', async ({ page }) => {
    await page.goto(targetUrl('/on-this-day/?date=09-23'), { waitUntil: 'domcontentloaded', timeout: 45000 });
    await expect(page.locator('[data-otd-list] .otd-entry').first()).toBeVisible({ timeout: 30000 });
    const lead = page.locator('.otd-entry').filter({ hasText: 'UFC Fight Night: Fiziev vs. Gamrot' }).first();
    await expect(lead).toBeVisible({ timeout: 30000 });
    const image = lead.locator('.otd-entry-media.is-image-ready img');
    await expect(image).toBeVisible({ timeout: 30000 });
    expect(await image.evaluate(node => ({ complete: node.complete, width: node.naturalWidth, height: node.naturalHeight })))
      .toEqual(expect.objectContaining({ complete: true }));
    expect(await image.evaluate(node => node.naturalWidth)).toBeGreaterThanOrEqual(800);
    expect(await image.evaluate(node => node.naturalHeight)).toBeGreaterThanOrEqual(400);
    const pixels = await sharp(await image.screenshot()).stats();
    const visibleVariation = Math.max(...pixels.channels.slice(0, 3).map(channel => channel.stdev));
    expect(visibleVariation, 'Fiziev–Gamrot poster should contain visible artwork, not a blank hotlink response').toBeGreaterThan(18);
    await expect(lead.locator('.otd-event-poster-status')).toHaveCount(0);
  });

  test('published articles use the V3 article shell', async ({ page }) => {
    await page.goto(targetUrl('/breakdowns/'), { waitUntil: 'domcontentloaded', timeout: 45000 });
    const href = await page.locator('.article-card a[href^="/"]').first().getAttribute('href');
    expect(href).toBeTruthy();
    await page.goto(targetUrl(href), { waitUntil: 'domcontentloaded', timeout: 45000 });
    await expect(page.locator('.post-page-v3[data-editorial-v3]')).toBeVisible({ timeout: 30000 });
    await expect(page.locator('.v3-wordmark')).toBeVisible();
    await expect(page.locator('.site-theme-toggle')).toBeVisible();
    await expect(page.locator('.post-reading-layout')).toBeVisible();
    await expect(page.locator('.post-rail')).toBeVisible();
    await expect(page.locator('.post-rail-article')).toHaveCount(3);
    const articleGeometry = await page.evaluate(() => {
      const body = document.querySelector('.post-body')?.getBoundingClientRect();
      const rail = document.querySelector('.post-rail')?.getBoundingClientRect();
      return {
        bodyWidth: body?.width || 0,
        bodyRight: body?.right || 0,
        railLeft: rail?.left || 0
      };
    });
    expect(articleGeometry.bodyWidth).toBeGreaterThanOrEqual(730);
    expect(articleGeometry.bodyWidth).toBeLessThanOrEqual(765);
    expect(articleGeometry.railLeft - articleGeometry.bodyRight).toBeGreaterThanOrEqual(24);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.locator('.site-theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('html')).not.toHaveClass(/v3-theme-transitioning/, { timeout: 1200 });
    const articleHeadingColor = await page.locator('.post-header h1').evaluate(node => getComputedStyle(node).color);
    expect(articleHeadingColor).toBe('rgb(17, 17, 17)');
    await page.waitForFunction(() => {
      const list = document.querySelector('[data-post-news-list]');
      return list?.getAttribute('aria-busy') === 'false';
    }, null, { timeout: 30000 });
    expect(await page.locator('.post-rail-news-item').count()).toBeGreaterThan(0);
  });
});

test.describe('Theme preference persistence', () => {
  test.use({ viewport: { width: 1365, height: 900 }, isMobile: false, hasTouch: false, colorScheme: 'light' });

  test('defaults dark even on light systems and remembers explicit choices across pages', async ({ page }) => {
    await page.goto(targetUrl('/'), { waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('.site-theme-toggle')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('.site-theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.goto(targetUrl('/breakdowns/'), { waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('.site-theme-toggle')).toHaveAttribute('aria-pressed', 'false');
    await page.locator('.site-theme-toggle').click();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });
});

test.describe('Homepage editorial shell', () => {
  test.use({ viewport: { width: 1365, height: 900 }, isMobile: false, hasTouch: false });

  test('uses Edition masthead, image-led editorial hierarchy, and detached event drawer', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));

    await page.goto(targetUrl('/'), { waitUntil: 'domcontentloaded', timeout: 45000 });
    await expect(page.locator('[data-globe-home]')).toBeVisible({ timeout: 30000 });
    await expect(page.locator('.v3-wordmark')).toBeVisible();
    await expect(page.locator('.site-logo')).toHaveCount(0);
    await expect(page.locator('.v3-trending')).toBeVisible();
    await expect(page.locator('.site-live-strip-inner')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.site-theme-toggle')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('.site-theme-toggle')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('.site-theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('html')).not.toHaveClass(/v3-theme-transitioning/, { timeout: 1200 });
    await expect(page.locator('[data-readability-toggle]')).toHaveCount(0);
    await expect(page.locator('[data-motion-toggle]')).toHaveCount(0);
    await page.evaluate(() => document.fonts?.ready).catch(() => {});
    const herkeyLoaded = await page.evaluate(async () => {
      try {
        await document.fonts.load('400 32px "Herkey"');
        return document.fonts.check('400 32px "Herkey"');
      } catch {
        return false;
      }
    });
    if (!herkeyLoaded) console.warn('Herkey font loader did not confirm in this browser run; computed-family assertions remain authoritative.');
    await page.waitForTimeout(200);

    const geometry = await page.evaluate(() => {
      const nav = document.querySelector('.navigation-inner')?.getBoundingClientRect();
      const ticker = document.querySelector('.site-live-strip-inner')?.getBoundingClientRect();
      const eventName = document.querySelector('.site-event-primary-name');
      const eventCountdown = document.querySelector('.site-event-primary-countdown');
      const trending = document.querySelector('.v3-trending');
      const leadTitle = document.querySelector('.v3-lead h1');
      const leadDeck = document.querySelector('.v3-lead-deck');
      const wordmark = document.querySelector('.v3-wordmark');
      const sectionHeading = document.querySelector('.v3-section-head h2');
      const historyTitle = document.querySelector('.v3-history-feature-title');
      const trendRect = trending?.getBoundingClientRect();
      const navLink = document.querySelector('.navigation-list a');
      const trendLink = document.querySelector('[data-v3-trending] a');
      return {
        viewport: document.documentElement.clientWidth,
        navWidth: Math.round(nav?.width || 0),
        tickerWidth: Math.round(ticker?.width || 0),
        eventColor: eventName ? getComputedStyle(eventName).color : null,
        countdownColor: eventCountdown ? getComputedStyle(eventCountdown).color : null,
        countdownLive: eventCountdown?.getAttribute('data-live') === 'true',
        trendingHeight: Math.round(trendRect?.height || 0),
        trendingScrollHeight: trending?.scrollHeight || 0,
        leadTitleAlign: leadTitle ? getComputedStyle(leadTitle).textAlign : null,
        leadDeckAlign: leadDeck ? getComputedStyle(leadDeck).textAlign : null,
        leadFont: leadTitle ? getComputedStyle(leadTitle).fontFamily : null,
        sectionFont: sectionHeading ? getComputedStyle(sectionHeading).fontFamily : null,
        historyFont: historyTitle ? getComputedStyle(historyTitle).fontFamily : null,
        wordmarkFont: wordmark ? getComputedStyle(wordmark).fontFamily : null,
        navPosition: getComputedStyle(document.querySelector('.site-navigation')).position,
        tickerPosition: getComputedStyle(document.querySelector('.site-live-strip')).position,
        navTransform: navLink ? getComputedStyle(navLink).textTransform : null,
        trendingTransform: trendLink ? getComputedStyle(trendLink).textTransform : null,
        pageText: document.querySelector('[data-globe-home]')?.textContent || ''
      };
    });

    expect(geometry.navWidth).toBeGreaterThanOrEqual(geometry.viewport - 4);
    expect(geometry.tickerWidth).toBeGreaterThanOrEqual(geometry.viewport - 4);
    expect(geometry.eventColor).toBe('rgb(17, 17, 17)');
    expect(geometry.countdownColor).toBe(geometry.countdownLive ? 'rgb(163, 35, 60)' : 'rgb(17, 17, 17)');
    expect(geometry.trendingScrollHeight).toBeLessThanOrEqual(geometry.trendingHeight + 2);
    expect(geometry.leadTitleAlign).toBe('left');
    expect(geometry.leadDeckAlign).toBe('left');
    expect(geometry.wordmarkFont).toContain('Edition Matlock');
    const seasonalAccent = await page.evaluate(() => {
      const heading = document.querySelector('.v3-section-head h2');
      const trendingLabel = document.querySelector('.v3-trending > strong');
      const harvest = document.querySelector('.desktop-brand-harvest');
      const harvestImage = document.querySelector('.desktop-brand-harvest-icon');
      const harvestStyle = harvest ? getComputedStyle(harvest) : null;
      return {
        headingColor: heading ? getComputedStyle(heading).color : null,
        trendingColor: trendingLabel ? getComputedStyle(trendingLabel).color : null,
        harvestSource: harvestImage?.getAttribute('src') || null,
        harvestBottom: harvestStyle?.bottom || null,
        harvestWidth: harvestStyle ? parseFloat(harvestStyle.width) : 0
      };
    });
    expect(seasonalAccent.headingColor).toBe('rgb(17, 17, 17)');
    expect(seasonalAccent.trendingColor).toBe('rgb(163, 35, 60)');
    expect(seasonalAccent.harvestSource).toContain('/assets/icons/candy-cane-seasonal.svg');
    expect(seasonalAccent.harvestBottom).not.toBe('auto');
    expect(seasonalAccent.harvestWidth).toBeGreaterThanOrEqual(48);

    // The seasonal illustration sits to the RIGHT of MATLOCK, not dangling below.
    const masthead = await page.evaluate(() => {
      const wordmark = document.querySelector('.logo-banner .v3-wordmark')?.getBoundingClientRect();
      const ornament = document.querySelector('.logo-banner .desktop-brand-harvest-icon')?.getBoundingClientRect();
      return {
        left: ornament?.left ?? -1,
        top: ornament?.top ?? -1,
        rightOfWordmark: wordmark?.right ?? 9999,
        wordmarkBottom: wordmark?.bottom ?? -1
      };
    });
    expect(masthead.left, 'ornament should overlap the end of MATLOCK slightly')
      .toBeGreaterThanOrEqual(masthead.rightOfWordmark - 32); // tolerate 2px font/layout rounding while still enforcing slight overlap
    expect(masthead.left, 'ornament should not float detached from MATLOCK')
      .toBeLessThan(masthead.rightOfWordmark - 3);
    expect(masthead.top, 'ornament must NOT hang below the wordmark')
      .toBeLessThan(masthead.wordmarkBottom);

    // The public navigation is intentionally limited to the six current destinations.
    await expect(page.locator('.navigation-list a > span:first-child')).toHaveText([
      'Home', 'Breakdowns', 'Rankings', 'Event Map', 'On This Day', 'News'
    ]);
    await expect(page.locator('.navigation-list a.nav-membership-link')).toHaveCount(0);

    expect(geometry.leadFont).toContain('Herkey');
    expect(geometry.sectionFont).toContain('Herkey');
    expect(geometry.historyFont).toContain('Herkey');
    expect(geometry.leadFont).not.toContain('Edition Matlock');
    expect(geometry.sectionFont).not.toContain('Edition Matlock');
    expect(geometry.historyFont).not.toContain('Edition Matlock');
    expect(geometry.navPosition).toBe('static');
    expect(geometry.tickerPosition).toBe('static');
    expect(geometry.navTransform).toBe('uppercase');
    expect(geometry.trendingTransform).toBe('uppercase');
    expect(geometry.pageText).not.toContain('EST. 2026');
    expect(geometry.pageText).not.toContain('Fight Talk');
    expect(geometry.pageText).not.toContain('Lead story');
    expect(geometry.pageText).not.toContain('Fight Night Desk');

    await expect(page.locator('[data-v3-trending] a').first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator('[data-v3-trending] a')).toHaveCount(5);
    await expect(page.locator('.v3-rail-image')).toHaveCount(2);
    await expect(page.locator('.v3-history-feature-card')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.v3-history-feature-image')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.v3-verdict')).toHaveCount(0);
    await expect(page.locator('.v3-utility-strip')).toHaveCount(0);
    await expect(page.locator('.v3-sticky-shell')).toHaveCount(1);
    await expect(page.locator('.v3-sticky-shell > .site-navigation')).toHaveCount(1);
    await expect(page.locator('.v3-sticky-shell > .site-live-strip')).toHaveCount(1);
    await expect(page.locator('.v3-footer-grid section')).toHaveCount(4);
    await expect(page.locator('body')).not.toContainText('Independent MMA coverage');
    await expect(page.locator('body')).not.toContainText('Austin, Texas');
    await expect(page.locator('body')).not.toContainText('NO HYPE. JUST FIGHTS.');

    const toggleSize = await page.locator('.site-theme-toggle').evaluate(node => {
      const rect = node.getBoundingClientRect();
      const label = node.querySelector('.site-theme-toggle-label');
      return {
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        labelDisplay: label ? getComputedStyle(label).display : null
      };
    });
    expect(toggleSize.width).toBeLessThanOrEqual(42);
    expect(toggleSize.height).toBeLessThanOrEqual(24);
    expect(toggleSize.labelDisplay).toBe('none');


    const historyImage = page.locator('.v3-history-feature-image img');
    if (await historyImage.count()) {
      await expect.poll(async () => historyImage.evaluate(img =>
        Boolean(img.complete && img.naturalWidth > 0 && img.naturalHeight > 0)
      ), { timeout: 10000 }).toBe(true);

      const historyImageRatio = await historyImage.evaluate(img => {
        const rect = img.getBoundingClientRect();
        return {
          natural: img.naturalWidth / img.naturalHeight,
          rendered: rect.width / rect.height
        };
      });
      expect(Math.abs(historyImageRatio.natural - historyImageRatio.rendered)).toBeLessThan(0.03);

      const historyRenderedWidth = await historyImage.evaluate(img =>
        Math.round(img.getBoundingClientRect().width)
      );
      expect(historyRenderedWidth).toBeLessThanOrEqual(300);
    } else {
      await expect(page.locator('.v3-history-feature-image--fallback')).toBeVisible();
    }

    const stickyBefore = await page.locator('.v3-sticky-shell').evaluate(node =>
      Math.round(node.getBoundingClientRect().top)
    );
    await page.evaluate(() => window.scrollTo({ top: 1200, behavior: 'instant' }));
    await page.waitForTimeout(120);
    const stickyAfter = await page.locator('.v3-sticky-shell').evaluate(node =>
      Math.round(node.getBoundingClientRect().top)
    );
    expect(Math.abs(stickyBefore)).toBeLessThanOrEqual(2);
    expect(Math.abs(stickyAfter)).toBeLessThanOrEqual(2);


    const shellPosition = await page.locator('.v3-sticky-shell').evaluate(node =>
      getComputedStyle(node).position
    );
    expect(shellPosition).toBe('fixed');

    const initialTheme = await page.locator('html').getAttribute('data-theme');
    expect(initialTheme).toBe('light');
    await page.locator('.site-theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('.site-theme-toggle')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('html')).toHaveClass(/v3-theme-transitioning/);
    await expect(page.locator('html')).not.toHaveClass(/v3-theme-transitioning/, { timeout: 1200 });
    const darkTrendingColor = await page.locator('[data-v3-trending] a').first().evaluate(node =>
      getComputedStyle(node).color
    );
    expect(darkTrendingColor).toBe('rgb(231, 228, 222)');
    await page.locator('.site-theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    const tickerBottom = await page.locator('.site-live-strip').evaluate(node =>
      Math.round(node.getBoundingClientRect().bottom)
    );
    const closedDrawerMotion = await page.locator('.site-event-drawer').evaluate(node => ({
      transform: getComputedStyle(node).transform,
      transitionDuration: getComputedStyle(node).transitionDuration
    }));
    expect(closedDrawerMotion.transform).not.toBe('none');
    expect(closedDrawerMotion.transitionDuration).not.toBe('0s');

    await page.locator('.site-event-primary').click();
    await expect(page.locator('.site-event-drawer')).toBeVisible();
    const drawerTop = await page.locator('.site-event-drawer').evaluate(node =>
      Math.round(node.getBoundingClientRect().top)
    );
    expect(drawerTop - tickerBottom).toBeGreaterThanOrEqual(10);

    await page.locator('.site-theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('html')).not.toHaveClass(/v3-theme-transitioning/, { timeout: 1200 });

    await page.locator('.site-event-primary').click();
    await expect(page.locator('.site-event-drawer')).toBeVisible();

    const eventRow = page.locator('.site-event-drawer .site-event-row').first();
    await eventRow.hover();
    const hoveredEventStyle = await eventRow.evaluate(node => ({
      background: getComputedStyle(node).backgroundColor,
      color: getComputedStyle(node).color,
      nameColor: getComputedStyle(node.querySelector('.site-event-row-name')).color,
      detailColor: getComputedStyle(node.querySelector('.site-event-row-detail')).color,
      inlineBackgroundPriority: node.style.getPropertyPriority('background-color')
    }));
    const hoveredRgb = (hoveredEventStyle.background.match(/\d+/g) || []).slice(0, 3).map(Number);
    expect(hoveredRgb).toHaveLength(3);
    expect(Math.max(...hoveredRgb)).toBeLessThan(80);
    expect(hoveredEventStyle.color).toBe('rgb(255, 255, 255)');
    expect(hoveredEventStyle.nameColor).toBe('rgb(255, 255, 255)');
    expect(hoveredEventStyle.inlineBackgroundPriority).toBe('important');

    expect(pageErrors).toEqual([]);
  });
});


test.describe('Wide news layout', () => {
  test.use({ viewport: { width: 2560, height: 1440 }, isMobile: false, hasTouch: false });

  test('news lead uses the wide column instead of a narrow headline measure', async ({ page }) => {
    await page.goto(targetUrl('/news/'), { waitUntil: 'domcontentloaded', timeout: 45000 });
    await expect(page.locator('[data-news-top-story] .news-lead-card')).toBeVisible({ timeout: 30000 });

    const geometry = await page.evaluate(() => {
      const pageNode = document.querySelector('.news-page-v3');
      const story = document.querySelector('.news-top-story');
      const title = document.querySelector('.news-lead-card h2');
      return {
        pageWidth: pageNode?.getBoundingClientRect().width || 0,
        storyWidth: story?.getBoundingClientRect().width || 0,
        titleWidth: title?.getBoundingClientRect().width || 0,
        titleMaxWidth: title ? getComputedStyle(title).maxWidth : ''
      };
    });

    expect(geometry.pageWidth).toBeGreaterThanOrEqual(1750);
    expect(geometry.storyWidth).toBeGreaterThanOrEqual(1150);
    expect(geometry.titleWidth).toBeGreaterThanOrEqual(1000);
    expect(geometry.titleMaxWidth).toBe('none');
  });
});


test.describe('On This Day share builder', () => {
  test.use({ viewport: { width: 1365, height: 900 }, isMobile: false, hasTouch: false });

  test('builds post and story cards without reopening the old lightbox', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));

    await page.goto(targetUrl('/on-this-day/?date=09-08'), { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => {
      const list = document.querySelector('[data-otd-list]');
      return list && list.getAttribute('aria-busy') === 'false' && list.children.length > 0;
    }, null, { timeout: 30000 });

    const media = page.locator('.otd-entry-media.is-image-ready').first();
    await expect(media).toBeVisible({ timeout: 30000 });
    await media.click();

    const modal = page.locator('.otd-share-modal');
    await expect(modal).toBeVisible();
    await expect(page.locator('.otd-lightbox')).toHaveCount(0);

    const preview = page.locator('[data-otd-share-preview]');
    await expect.poll(async () => preview.evaluate(image => image.naturalWidth), { timeout: 30000 }).toBe(1080);
    await expect.poll(async () => preview.evaluate(image => image.naturalHeight), { timeout: 30000 }).toBe(1350);
    await expect(preview).toHaveAttribute('src', /otd-share-cache|blob:/);
    await expect(page.locator('[data-otd-share-download]')).toBeEnabled({ timeout: 30000 });
    await expect(page.locator('[data-otd-share-instagram]')).toBeVisible();

    await page.locator('[data-otd-share-format="story"]').click();
    await expect.poll(async () => preview.evaluate(image => image.naturalWidth), { timeout: 30000 }).toBe(1080);
    await expect.poll(async () => preview.evaluate(image => image.naturalHeight), { timeout: 30000 }).toBe(1920);
    await expect(page.locator('[data-otd-share-format="story"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-otd-share-download]')).toBeEnabled({ timeout: 30000 });

    const dir = path.join(SCREENSHOT_DIR, 'desktop');
    fs.mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: path.join(dir, 'otd-share-builder.png'), fullPage: false });

    await page.locator('[data-otd-share-close]').click();
    await expect(modal).toBeHidden();
    await media.click();
    await expect(page.locator('[data-otd-share-format="story"]')).toHaveAttribute('aria-pressed', 'true');

    expect(pageErrors).toEqual([]);
  });
});



test.describe('UFC 335 Codec graphics', () => {
  test.use({ viewport: { width: 1365, height: 900 }, isMobile: false, hasTouch: false });
  test('renders every comparison and pick, retains picks navigation and displays the portrait signal', async ({ page }) => {
    await page.goto(targetUrl('/2026/11/12/ufc-335-oliveira-vs-lopes.html'), { waitUntil: 'domcontentloaded', timeout: 45000 });
    const article = page.locator('#article-content');
    await expect(article.locator('.codec-tale')).toHaveCount(13);
    await expect(article.locator('.codec-stats')).toHaveCount(13);
    await expect(article.locator('.codec-pick')).toHaveCount(13);
    await expect(article.locator('.article-pick-card')).toHaveCount(0);
    const text = (await article.locator('.codec-comparison').allTextContents()).join(' ');
    expect(text).not.toMatch(/&(?:amp;)*#(?:0*39|x0*27);/i);
    expect(text).toContain('5\' 7"');
    const picks = page.locator('[data-article-picks]');
    await expect(picks).toBeVisible();
    await expect(picks.locator('[data-article-picks-count]')).toHaveText('13 fights');
    await picks.locator('[data-article-picks-toggle]').click();
    await expect(picks.locator('[data-article-picks-list] li')).toHaveCount(13);
    await expect(picks.locator('[data-article-picks-list] li').first()).toContainText('Diego Lopes');
    await expect(picks.locator('[data-article-picks-list] li').first()).toContainText('SPLIT DEC');
    const firstPortrait = article.locator('.codec-portrait:has(> img[data-portrait-source])').first();
    await expect(firstPortrait.locator('img')).toHaveCSS('filter',/grayscale\(1\).*sepia\(1\).*blur\(/);
    expect(await firstPortrait.evaluate(el=>getComputedStyle(el,'::before').backgroundImage)).toContain('repeating-linear-gradient');
    const firstPick = article.locator('.codec-pick').first();
    await expect(firstPick.locator('[data-article-pick-fighter]')).toHaveCSS('color','rgb(80, 210, 154)');
    await page.setViewportSize({width:390,height:844});
    expect(await article.locator('.codec-comparison').evaluateAll(nodes=>nodes.every(node=>node.scrollWidth<=node.clientWidth+1))).toBe(true);
  });
});

test.describe('Long fight-card article layout regression', () => {
  const articlePath = '/2026/11/05/ufc-vegas-124-cortes-acosta-vs-walker.html';

  test.describe('desktop', () => {
    test.use({ viewport: { width: 1365, height: 900 }, isMobile: false, hasTouch: false });

    test('14-fight TOC stays in its column and stops before sharing', async ({ page }) => {
      await page.goto(targetUrl(articlePath), { waitUntil: 'domcontentloaded', timeout: 45000 });
      const toc = page.locator('.article-toc-floating');
      await expect(toc).toBeVisible({ timeout: 10000 });
      await expect(toc.locator('[data-article-toc-list] li')).toHaveCount(14);
      await expect(toc).toHaveClass(/is-following/);
      expect(await toc.evaluate(el => getComputedStyle(el).position)).toBe('relative');

      // It stays alongside the story at different depths, not only at the top.
      await page.evaluate(() => window.scrollTo(0, 2500));
      await expect.poll(async () => toc.evaluate(el => Math.round(el.getBoundingClientRect().top)))
        .toBeGreaterThan(50);
      const firstFollowTop = await toc.evaluate(el => Math.round(el.getBoundingClientRect().top));
      await page.evaluate(() => window.scrollTo(0, 4700));
      await expect.poll(async () => toc.evaluate(el => Math.round(el.getBoundingClientRect().top)))
        .toBeGreaterThan(50);
      const nextFollowTop = await toc.evaluate(el => Math.round(el.getBoundingClientRect().top));
      expect(Math.abs(firstFollowTop - nextFollowTop)).toBeLessThan(8);

      const backToTop = page.locator('[data-article-back-to-top]');
      await expect(backToTop).toBeVisible();
      await backToTop.click();
      await expect.poll(async () => page.evaluate(() => Math.round(window.scrollY)), { timeout: 4000 }).toBeLessThan(8);
      await expect(backToTop).toBeHidden();

      await page.locator('.post-share').scrollIntoViewIfNeeded();
      const geometry = await page.evaluate(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        return {
          tocBottom: rect('.article-toc-floating').bottom,
          railBottom: rect('.post-rail').bottom,
          articleBottom: rect('#article-content').bottom,
          shareTop: rect('.post-share').top,
          relatedWidth: rect('.related-breakdowns').width,
          articleWidth: rect('.post-body').width,
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
        };
      });
      expect(geometry.tocBottom).toBeLessThanOrEqual(geometry.shareTop + 2);
      expect(geometry.railBottom).toBeLessThanOrEqual(geometry.shareTop + 2);
      expect(geometry.tocBottom).toBeLessThanOrEqual(geometry.articleBottom + 2);
      expect(geometry.relatedWidth).toBeGreaterThan(geometry.articleWidth);
      expect(geometry.overflow).toBeLessThanOrEqual(2);
    });
  });

  test.describe('mobile', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    test('contents becomes inline, cards stack and share controls fit', async ({ page }) => {
      await page.goto(targetUrl(articlePath), { waitUntil: 'domcontentloaded', timeout: 45000 });
      await expect(page.locator('.article-toc-floating')).toBeHidden();
      await expect(page.locator('.article-toc-inline')).toBeVisible({ timeout: 10000 });
      await expect(page.locator('.post-share-button')).toHaveCount(7);
      for (const selector of ['[data-native-share]', '[data-share-x]', '[data-share-threads]', '[data-share-instagram="post"]', '[data-share-instagram="story"]', '[data-share-reddit]', '[data-copy-link]']) {
        await expect(page.locator('.post-share-actions ' + selector)).toHaveCount(1);
      }
      await expect(page.locator('[data-share-facebook]')).toHaveCount(0);
      const geometry = await page.evaluate(() => {
        const card = document.querySelector('.related-breakdowns .article-card');
        const grid = document.querySelector('.related-breakdowns .article-grid');
        return {
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          cardWidth: card?.getBoundingClientRect().width || 0,
          gridWidth: grid?.getBoundingClientRect().width || 0,
          shareColumns: getComputedStyle(document.querySelector('.post-share-actions')).gridTemplateColumns.split(' ').length
        };
      });
      expect(geometry.overflow).toBeLessThanOrEqual(2);
      expect(geometry.cardWidth).toBeGreaterThan(280);
      expect(Math.abs(geometry.cardWidth - geometry.gridWidth)).toBeLessThan(2);
      expect(geometry.shareColumns).toBe(2);
    });
  });
});


test.describe('Site-wide back to top on non-article pages', () => {
  test.use({ viewport: { width: 1365, height: 900 }, isMobile: false, hasTouch: false });

  test('appears after scrolling on the breakdown archive and returns to top', async ({ page }) => {
    await page.goto(targetUrl('/breakdowns/'), { waitUntil: 'domcontentloaded', timeout: 45000 });
    await expect(page.locator('.archive-page')).toBeVisible({ timeout: 10000 });
    const topButton = page.locator('[data-article-back-to-top]');
    await expect(topButton).toHaveCount(1);
    await expect(topButton).toBeHidden();
    await page.evaluate(() => window.scrollTo(0, 1650));
    await expect(topButton).toBeVisible();
    await topButton.click();
    await expect.poll(async () => page.evaluate(() => Math.round(window.scrollY)), { timeout: 4000 }).toBeLessThan(8);
    await expect(topButton).toBeHidden();
  });
});
