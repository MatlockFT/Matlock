import assert from 'node:assert/strict';
import { readFile, readdir, writeFile } from 'node:fs/promises';

const providerIndex = 'https://combatsportsnow.com/';
const approvedPromoters = new Set([
    'islandfights.com', 'cffc.tv', 'furyfc.tv', 'cagewarriors.com', 'ufc.com', 'pflmma.com', 'onefc.com', 'rizinff.com',
    'oktagonmma.com', 'kswmma.com', 'aresfighting.com', 'hexagonemma.fr', 'fnc.hr',
    'eternalmma.com', 'deep2001.com', 'shooto-mma.com', 'fightmfl.com',
    'louneglia.com', 'rfcmma.com', 'unifiedmma.ca', 'fcrmma.com', 'tuffnuff.com', 'welovemma.de', 'efcworldwide.com'
]);
const numberedEvent = /(?<!\d)\d{1,3}$/;
const watchLanguage = /\b(?:watch live|watch (?:the )?(?:event|stream|ppv|on)|live on|live stream|livestream|main card|buy ppv|buy pay per view|order ppv|en direct|transmisja na żywo|živě|live ansehen)\b/i;
const partialContent = /\b(?:prelims?|preliminary|weigh[ -]?ins?|press conference|highlights?|replays?|previous|watch party|countdown|trailer|teaser)\b/i;
const normalize = value => String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const cleanHtml = value => String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/&#(\d+);/g, (_, code) => Number(code) < 65536 ? String.fromCharCode(Number(code)) : ' ').replace(/&(?:[a-z]+|#x[\da-f]+);/gi, ' ').replace(/\s+/g, ' ').trim();
const host = url => url.hostname.replace(/^www\./, '');
const get = async (url, allowedHost) => {
    try {
        for (let redirects = 0; redirects < 3; redirects++) {
            const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(6500) });
            if (response.ok) return { url: response.url, html: await response.text() };
            if (response.status < 300 || response.status >= 400) return null;
            const next = new URL(response.headers.get('location'), url);
            if (next.protocol !== 'https:' || host(next) !== allowedHost) return null;
            url = next.href;
        }
    } catch {
        return null;
    }
    return null;
};

function webUrl(value, base) {
    if (!value) return null;
    try {
        const url = new URL(value.replace(/&amp;/gi, '&'), base);
        return url.protocol === 'https:' && !url.username && !url.password ? url : null;
    } catch {
        return null;
    }
}

function links(html, base) {
    return Array.from(html.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi),
        ([, , url, label]) => ({ url: webUrl(url, base), label: cleanHtml(label) })).filter(link => link.url);
}

function eventKey(event) {
    const short = normalize(String(event.title || '').split(/[:|]/)[0]);
    return numberedEvent.test(short) ? short : normalize(event.title);
}

function hasEventName(text, title) {
    const aliases = value => value.replace(/\bcage warriors (\d+)\b/g, 'cw $1');
    return title.length >= 7 && ` ${aliases(normalize(text))} `.includes(` ${aliases(title)} `);
}

function destination(url) {
    const path = url.pathname;
    switch (host(url)) {
        case 'ufcfightpass.com': return /^\/live\/\d+\/?$/.test(path) ? 'UFC Fight Pass' : '';
        case 'oktagon.tv': return /\/(?:event|events)\/[^/]+\/?$/.test(path) ? 'OKTAGON TV' : '';
        case 'kswtv.com': return /\/(?:event|events|ppv)\/[^/]+\/?$/.test(path) ? 'KSW TV' : '';
        case 'combatsportsnow.com': return /^\/event\/[^/]+\/?$/.test(path) ? 'Combat Sports Now' : '';
        case 'spectationsports.com': return /\/(?:event|events|videos|watch)\/[^/]+\/?$/.test(path) ? 'Spectation Sports' : '';
        case 'youtube.com': return (path === '/watch' && /^[\w-]{11}$/.test(url.searchParams.get('v') || '')) ||
            /^\/live\/[\w-]{11}\/?$/.test(path) ? 'YouTube' : '';
        case 'youtu.be': return /^\/[\w-]{11}\/?$/.test(path) ? 'YouTube' : '';
        default: return '';
    }
}

function eventPageStream({ url, html }, event) {
    const source = webUrl(url);
    if (!source || !approvedPromoters.has(host(source))) return null;
    const title = cleanHtml(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
    const key = eventKey(event);
    if (!hasEventName(title, key)) return null;
    const main = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1] ||
        html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1];
    if (!main) return null;
    const content = main.replace(/<(nav|header|footer|aside|script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
    const candidates = new Map();
    for (const link of links(content, url)) {
        const provider = destination(link.url);
        if (!provider || partialContent.test(link.label)) continue;
        const tiedToEvent = hasEventName(link.url.pathname, key);
        if (!watchLanguage.test(link.label) && !tiedToEvent) continue;
        if (provider === 'YouTube' && !/\b(?:watch live|(?:full event|main card|live) stream|main card live)\b/i.test(link.label)) continue;
        const rank = tiedToEvent ? 2 : /\bmain card\b/i.test(link.label) ? 1 : 0;
        const previous = candidates.get(link.url.href);
        if (!previous || rank > previous.rank) candidates.set(link.url.href, { provider, rank });
    }
    const ranked = [...candidates].sort((a, b) => b[1].rank - a[1].rank);
    if (!ranked.length || ranked[0][1].rank === ranked[1]?.[1].rank) return null;
    const [stream, {provider}] = ranked[0];
    return { url: stream, provider, evidence: url };
}

function furyViewing({ url, html }, event) {
    const source = webUrl(url);
    if (!source || host(source) !== 'furyfc.tv' || source.pathname.replace(/\/$/, '') !== '/events') return null;
    const cards = [...html.matchAll(/<h[2-6]\b[^>]*>([^]*?)<\/h[2-6]>/gi)]
        .filter(([, content]) => /\bFURY FC \d+\b/i.test(cleanHtml(content)));
    const index = cards.findIndex(([, content]) => hasEventName(cleanHtml(content), eventKey(event)));
    if (index === -1) return null;
    const card = html.slice(cards[index].index, cards[index + 1]?.index);
    const text = cleanHtml(card.split(/<\/main>/i)[0]);
    const day = new Date(event.date + 'T12:00:00Z');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const datePattern = new RegExp('\\b' + months[day.getUTCMonth()] + '[a-z]* ' +
        day.getUTCDate() + '(?:st|nd|rd|th)?[,]? ' + day.getUTCFullYear() + '\\b', 'i');
    if (!datePattern.test(text)) return null;

    const candidates = links(card.split(/<\/main>/i)[0], url);
    const main = candidates.find(link => /^watch main card$/i.test(link.label) &&
        host(link.url) === 'ufcfightpass.com' && /^(?:\/(?:home)?\/?|\/live\/\d+\/?)$/.test(link.url.pathname));
    if (!main) return null;
    const prelims = candidates.find(link => /^watch prelims$/i.test(link.label) &&
        host(link.url) === 'onlyfans.com' && /^\/furyfighting\/?$/i.test(link.url.pathname));
    const schedule = [...text.matchAll(/\b(PRELIMS|MAIN CARD):\s*\d{1,2}:\d{2}\s*(?:am|pm)\s*PT\s*\/\s*(\d{1,2}:\d{2}\s*(?:am|pm)\s*CT)\b/gi)]
        .map(([, part, time]) => ({ title: /^prelims$/i.test(part) ? 'Prelims' : 'Main Card', time: time.toUpperCase() }));
    return {
        url: main.url.href, provider: 'UFC Fight Pass', evidence: url,
        ...(prelims && { prelims: { url: prelims.url.href, provider: 'OnlyFans' } }),
        ...(schedule.length && { schedule })
    };
}

function isLiveListing({html}, event) {
    const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] || '';
    const headings = [...main.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)];
    const day = new Date(`${event.date}T12:00:00Z`);
    const month = day.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
    const localDate = new RegExp(`\\b${month} +${day.getUTCDate()}(?:st|nd|rd|th)?[ ,]+${day.getUTCFullYear()}\\b`, 'i');
    const text = cleanHtml(main.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ''));
    return headings.some(([, heading]) => hasEventName(cleanHtml(heading), eventKey(event))) &&
        localDate.test(text) && /\bWatch Live\b/i.test(text);
}

function rightsGuide(event) {
    if (/^CFFC \d+\b/i.test(event.title) && event.promotion_key === 'cffc') {
        return {url: 'https://ufcfightpass.com/', provider: 'UFC Fight Pass', evidence: 'https://cffc.tv/faq-contact'};
    }
    const source = webUrl(event.official_url);
    if (/^UFC (?:\d+|Fight Night)\b/i.test(event.promotion) && source && host(source) === 'ufc.com') {
        return {
            url: 'https://www.paramountplus.com/shows/ufc/', provider: 'Paramount+', market: 'U.S.',
            evidence: 'https://support.paramountplus.com/s/article/PI-Is-UFC-on-Paramount-available-in-my-region?language=en_US'
        };
    }
    return null;
}

if (process.argv.includes('--self-test')) {
    const event = { title: 'CFFC 162: Resende vs Olajiga', date: '2026-12-04' };
    const url = 'https://cffc.tv/news/cffc-162';
    const stream = 'https://ufcfightpass.com/live/320992';
    const html = `<title>CFFC 162 Preview</title><main><nav><a href="https://ufcfightpass.com/live/123">Watch live</a></nav>
        <a href="https://www.youtube.com/watch?v=abcdefghijk">Prelims live stream</a>
        <a href="${stream}">Main card</a></main>`;
    assert.equal(eventPageStream({url, html}, event)?.url, stream);
    assert.equal(eventPageStream({url: 'https://unofficial.example/cffc-162', html}, event), null);
    assert.equal(eventPageStream({url, html: html.replace('162 Preview', '1620 Preview')}, event), null);
    assert.equal(eventPageStream({url, html: html.replace('Main card', 'Highlights')}, event), null);
    const listing = { html: '<main><h1>CFFC 162</h1><h2>December 4th, 2026</h2><p>Watch Live</p></main>' };
    assert.equal(isLiveListing(listing, event), true);
    assert.equal(isLiveListing(listing, {...event, date: '2026-12-05'}), false);
    const fury = { title: 'FURY FC 126', date: '2026-12-06' };
    const schedule = { url: 'https://www.furyfc.tv/events', html: '<main><h4>FURY FC 126</h4><h2>SUN DEC 6 2026</h2>' +
        '<p>PRELIMS: 11:00am PT/ 1:00pm CT MAIN CARD: 2:30pm PT/ 4:30pm CT</p>' +
        '<a href="https://onlyfans.com/furyfighting">Watch prelims</a>' +
        '<a href="https://ufcfightpass.com/home">Watch main card</a><h4>FURY FC 127</h4></main>' };
    assert.equal(furyViewing(schedule, fury)?.prelims.url, 'https://onlyfans.com/furyfighting');
    assert.equal(furyViewing(schedule, fury)?.schedule[1].time, '4:30PM CT');
    assert.equal(furyViewing(schedule, {...fury, date: '2026-12-07'}), null);
    console.log('Event Map viewing checks passed: official evidence, event identity, dates and live main-card links.');
    process.exit(0);
}

const read = async (name) => JSON.parse(await readFile(`_data/${name}.json`, 'utf8'));
const overrides = await read('event_map_overrides');
const names = (await readdir('_data')).filter(name => name.endsWith('_mma_events.json')).map(name => name.slice(0, -5));
const feeds = await Promise.all([...names, 'event_map_us', 'upcoming_events'].map(read));
const today = new Date(Date.now() - 16 * 3600000).toISOString().slice(0, 10);
const events = [...new Map(feeds.flatMap(feed => (feed.events || []).map(event => [event.id, event]))).values()]
    .filter(event => event.id && /^\d{4}-\d{2}-\d{2}$/.test(event.date || '') && event.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
const lineup = await get(providerIndex, 'combatsportsnow.com');
const listings = lineup
    ? [...new Set(links(lineup.html, lineup.url).filter(link => destination(link.url) === 'Combat Sports Now').map(link => link.url.href))]
    : [];
const requests = new Map();
function fetchPage(url) {
    if (!requests.has(url.href)) requests.set(url.href, get(url.href, host(url)));
    return requests.get(url.href);
}

async function findViewing(event) {
    const override = overrides[event.id];
    const source = webUrl(override?.official_url || event.official_url);
    const manual = override?.viewing;
    const manualUrl = webUrl(manual?.url);
    if (manual?.date === event.date && manual.provider && manualUrl && source && approvedPromoters.has(host(source))) {
        return { ...manual, url: manualUrl.href, evidence: webUrl(manual.evidence)?.href || source.href };
    }
    if (source && source.pathname !== '/' && approvedPromoters.has(host(source))) {
        const page = await fetchPage(source);
        const stream = page && (furyViewing(page, event) || eventPageStream(page, event));
        if (stream) return stream;
    }
    const listing = listings.find(url => hasEventName(new URL(url).pathname.replace(/^\/event\//, ''), eventKey(event)));
    if (listing) {
        const page = await fetchPage(new URL(listing));
        if (page && isLiveListing(page, event)) return { url: page.url, provider: 'Combat Sports Now', evidence: page.url };
    }
    return rightsGuide(event);
}

const found = [];
for (let index = 0; index < events.length; index += 8) {
    found.push(...await Promise.all(events.slice(index, index + 8).map(async event => {
        const viewing = await findViewing(event);
        return viewing ? [event.id, { date: event.date, ...viewing }] : null;
    })));
}
const data = Object.fromEntries(found.filter(Boolean).sort(([a], [b]) => a.localeCompare(b)));
await writeFile('_data/event_map_viewing.json', JSON.stringify(data, null, 2) + '\n');
console.log(`Verified viewing for ${Object.keys(data).length} upcoming events.`);
