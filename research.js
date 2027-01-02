import { execFile } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const actions = ['monitor', 'checkExposure', 'investigateMove', 'verifyDevelopment'];
const issuerNames = {
    'D05.SI': ['DBS'], 'O39.SI': ['OCBC', 'Oversea-Chinese Banking'], 'S68.SI': ['Singapore Exchange', 'SGX Group'],
    'AIY.SI': ['iFAST'], '2826.HK': ['Global X China Cloud Computing'], '3067.HK': ['iShares Hang Seng TECH'],
    AAPL: ['Apple'], MSFT: ['Microsoft'], TSLA: ['Tesla'], NVDA: ['Nvidia'], VEEV: ['Veeva'], CRWD: ['CrowdStrike']
};
export function matches(ticker, name, title) {
    if (/(says|according to|:|–)\s*(ocbc|dbs|uob)\b|\b(ocbc|dbs|uob) (securities|analysts?|research|rates|upgrades|downgrades|recommends|sees|picks)\b/i.test(title))
        return false;
    if (/moomoo|happy new year|wish everyone|\$[A-Z]{2,}|\bforum\b/i.test(title))
        return false;
    if (/ - (moomoo|yahoo finance|google finance|marketwatch|tradingview)$/i.test(title) && title.split(" - ")[0].split(/\s+/).length < 6)
        return false;
    const token = name.split(/[ ,]/)[0];
    const names = issuerNames[ticker] ?? (token.length >= 4 && !/^(global|ishares|vanguard|spdr|first|china|bank|united|invesco)$/i.test(token) ? [token] : []);
    const words = ' ' + title.toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' ';
    return [...names, ...(ticker.length >= 3 ? [ticker] : [])].some(x => words.includes(' ' + x.toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' '));
}
const topics = {
    cost: [/cost|price hike|margin|expense/i, 'Compare input costs with reported margins to assess earnings pressure.'],
    regulation: [/regulat|export|bill|tariff|ban\b|law\b|sanction/i, 'Check the scope and timing of the rule against the issuer’s affected revenue.'],
    results: [/earnings|profit|revenue|results|guidance/i, 'Compare reported results with guidance before revising earnings expectations.'],
    valuation: [/valuation|undervalu|overvalu|fair value|price target/i, 'Check the valuation assumptions against reported earnings and peer multiples.'],
    demand: [/sold|sales|deliver|order|demand|shipment/i, 'Compare volumes with guidance and margins to assess the effect on earnings.'],
    dividend: [/dividend|payout|distribution/i, 'Verify the distribution date and cash-flow coverage before revising income expectations.']
};
export function evidence(topic, article) {
    const text = article.title + ' ' + article.summary;
    const step = [topics[topic], ...Object.values(topics)].find(t => t && t[0].test(text));
    return '“' + article.title.slice(0, 115) + (article.title.length > 115 ? '…' : '') + '” — ' + (step?.[1] ?? 'Verify the report against company disclosures before changing the allocation.');
}
const feeds = new Map();
const clean = (x) => x.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
async function feed(url, cutoff, google = false, ticker = '') {
    const hit = feeds.get(url);
    let stories = [];
    if (hit && hit.until > Date.now())
        stories = hit.stories;
    else {
        const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10000) });
        if (!r.ok)
            throw Error('Feed unavailable');
        const xml = await r.text();
        for (const item of xml.split('<item>').slice(1)) {
            const get = (tag) => clean(item.split('<' + tag + '>')[1]?.split('</' + tag + '>')[0] || '');
            const title = get('title').slice(0, 220), link = get('link'), time = Date.parse(get('pubDate'));
            if (google && ticker.endsWith(".SI") && !title.toLowerCase().startsWith((issuerNames[ticker]?.[0] || ticker).toLowerCase()))
                continue;
            if (google && !/ - (Reuters|Bloomberg|The Business Times|The Straits Times|CNA|CNBC|Financial Times|Yahoo Finance|The Edge Singapore|South China Morning Post|Nikkei Asia|Business Wire|MarketWatch|Channel News Asia)$/i.test(title))
                continue;
            if (!title || !Number.isFinite(time) || time > Date.now() || !/^https:\/\//i.test(link))
                continue;
            try {
                new URL(link);
            }
            catch {
                continue;
            }
            stories.push({ title, url: link, date: new Date(time).toISOString().slice(0, 10), summary: google ? '' : get('description').slice(0, 460) });
        }
        if (feeds.size > 150)
            feeds.clear();
        feeds.set(url, { until: Date.now() + 600000, stories });
    }
    return stories.filter(s => s.date <= cutoff && Date.parse(cutoff) - Date.parse(s.date) < 14 * 86400000).sort((a, b) => b.date.localeCompare(a.date));
}
function run(file, args, input = '') {
    return new Promise((resolve, reject) => {
        const proc = execFile(file, args, { timeout: 90000, maxBuffer: 8000000 }, (err, out) => err ? reject(err) : resolve(out));
        proc.stdin?.on('error', () => { });
        proc.stdin?.end(input);
    });
}
let binary;
async function compile() {
    const path = join(await mkdtemp(join(tmpdir(), 'ifast-ai-')), 'review');
    await run('/usr/bin/swiftc', ['-parse-as-library', join(process.cwd(), 'Adviser.swift'), '-o', path]);
    return path;
}
let tail = Promise.resolve();
export const research = async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    const finish = (value) => res.end(JSON.stringify(value));
    try {
        if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json' || req.headers['sec-fetch-site'] !== 'same-origin')
            throw Error();
        let body = '';
        for await (const chunk of req) {
            body += chunk;
            if (body.length > 1500)
                throw Error();
        }
        const { ticker, date, weight, daily, monthly, volatility, flag, name } = JSON.parse(body);
        if (typeof name !== 'string' || name.length > 160 || typeof ticker !== 'string' || !/^[A-Z0-9][A-Z0-9-]{0,10}(\.[A-Z]{1,3})?$/.test(ticker) || !/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) ||
            ![weight, daily, volatility, monthly].every(Number.isFinite) || !['Unusual', 'Within range'].includes(flag))
            throw Error();
        let stories = [];
        let failure = false;
        try {
            stories = await feed('https://feeds.finance.yahoo.com/rss/2.0/headline?s=' + ticker + '&region=US&lang=en-US', date);
        }
        catch {
            failure = true;
        }
        stories = stories.filter(a => matches(ticker, name, a.title)).slice(0, 3);
        if (!stories.length) {
            const aliases = { '2826.HK': 'Global X China Cloud Computing ETF', '3067.HK': 'iShares Hang Seng TECH ETF', 'D05.SI': 'DBS Group', 'S68.SI': 'Singapore Exchange', 'O39.SI': 'OCBC', 'AIY.SI': 'iFAST Corporation' };
            const start = new Date(Date.parse(date) - 14 * 86400000).toISOString().slice(0, 10);
            const end = new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10);
            try {
                stories = await feed('https://news.google.com/rss/search?q=' + encodeURIComponent((aliases[ticker] || ticker) + ' stock after:' + start + ' before:' + end) + '&hl=en-SG&gl=SG&ceid=SG:en', date, true, ticker);
            }
            catch {
                failure = true;
            }
        }
        stories = stories.filter(a => matches(ticker, name, a.title)).slice(0, 3);
        if (!stories.length) {
            finish({ error: failure ? 'News unavailable' : 'No recent news' });
            return;
        }
        if (res.destroyed)
            return;
        const input = JSON.stringify({ ticker, name, date, weightPct: weight, dailyPct: daily, monthlyPct: monthly, volatilityPct: volatility, flag, news: stories.map(({ title, summary }, i) => ({ id: i + 1, title, summary })) });
        const job = tail.then(async () => {
            if (res.destroyed)
                return;
            try {
                binary ??= compile().catch(e => { binary = undefined; throw e; });
                const result = JSON.parse(await run(await binary, [], input));
                const article = stories[Number(result.source) - 1];
                if (!article) {
                    finish({ error: 'No relevant match', stories });
                    return;
                }
                if (!actions.includes(result.action)) {
                    finish({ error: 'Check source manually', stories });
                    return;
                }
                finish({ article, action: result.action, reason: evidence(result.topic, article) });
            }
            catch {
                finish({ error: 'No AI result', stories });
            }
        });
        tail = job.catch(() => { });
        await job;
    }
    catch {
        res.statusCode = 400;
        finish({ error: 'Check research inputs' });
    }
};
export const factsheet = async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    const reader = req.url === '/read';
    const reply = (data) => { res.end(JSON.stringify(data)); };
    try {
        if (req.method !== 'POST' || req.headers['sec-fetch-site'] !== 'same-origin' || (!reader && req.url !== '/review'))
            throw Error();
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
            size += chunk.length;
            if (size > (reader ? 20971520 : 16000))
                throw Error();
            chunks.push(chunk);
        }
        const data = Buffer.concat(chunks);
        if (reader) {
            if (!data.subarray(0, 1024).includes('%PDF-'))
                throw Error();
            binary ??= compile().catch(e => { binary = undefined; throw e; });
            reply({ pages: JSON.parse(await run(await binary, ['--pdf'], data)) });
            return;
        }
        const { title, passages } = JSON.parse(data.toString());
        if (typeof title !== 'string' || !Array.isArray(passages) || !passages.length || passages.length > 10 ||
            !passages.every(x => typeof x === 'string' && x.length <= 300))
            throw Error();
        const job = tail.then(async () => {
            if (res.destroyed)
                return;
            binary ??= compile().catch(e => { binary = undefined; throw e; });
            const prompt = JSON.stringify({ title: title.slice(0, 170), extracts: passages.map((text, i) => ({ id: i + 1, text })) });
            const output = JSON.parse(await run(await binary, ['--facts'], prompt));
            const id = Number(output.passage);
            if (!Number.isInteger(id) || id < 1 || id > passages.length || !['checkRisk', 'checkTerms', 'monitor'].includes(output.focus)) {
                reply({ error: 'No supported AI finding' });
                return;
            }
            reply({ index: id - 1, focus: output.focus });
        });
        tail = job.catch(() => { });
        await job;
    }
    catch {
        res.statusCode = 422;
        reply({ error: reader ? 'Cannot read PDF. Check encryption, format, page count and local PDF support.' : 'Local AI unavailable. Review extracted evidence manually.' });
    }
};
