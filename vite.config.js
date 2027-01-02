import { research, factsheet } from './research.js';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const cache = new Map();
async function historyFor(symbol) {
    const url = 'https://query1.finance.yahoo.com/v8/finance/chart/' + symbol + '?range=2y&interval=1d';
    const response = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(12000) });
    if (!response.ok)
        throw Error('Quote unavailable');
    const a = (await response.json()).chart.result[0];
    const m = a.meta;
    if (m.symbol.toUpperCase() !== symbol || !['ETF', 'EQUITY', 'CURRENCY'].includes(m.instrumentType))
        throw Error('Check symbol');
    const fmt = new Intl.DateTimeFormat('sv-SE', { timeZone: m.exchangeTimezoneName, year: 'numeric', month: '2-digit', day: '2-digit' });
    const bars = a.timestamp.map((t, i) => ({
        date: fmt.format(new Date(t * 1000)), close: a.indicators.quote[0].close[i], adj: a.indicators.adjclose?.[0]?.adjclose?.[i] ?? null
    }));
    // Avoid comparing a partial session with a full trading day.
    const session = m.currentTradingPeriod?.regular;
    if (session && Date.now() / 1000 < session.end && bars.at(-1)?.date === fmt.format(new Date(session.start * 1000)))
        bars.pop();
    return JSON.stringify({ name: m.shortName || m.longName || symbol, currency: m.currency, bars });
}
function install(server) {
    server.middlewares.use('/api/factsheet', factsheet);
    server.middlewares.use('/api/research', research);
    server.middlewares.use('/api/history', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        const symbol = req.url?.slice(1) ?? '';
        if (req.method !== 'GET' || !/^(USD|HKD|EUR|GBP|JPY|AUD)SGD=X$/.test(symbol) && !/^[A-Z0-9][A-Z0-9-]{0,10}(\.[A-Z]{1,3})?$/.test(symbol)) {
            res.statusCode = 400;
            res.end('{}');
            return;
        }
        try {
            let entry = cache.get(symbol);
            if (!entry || entry.expires < Date.now()) {
                if (cache.size >= 250)
                    cache.delete(cache.keys().next().value);
                entry = { expires: Date.now() + 300000, data: historyFor(symbol) };
                cache.set(symbol, entry);
            }
            res.end(await entry.data);
        }
        catch {
            cache.delete(symbol);
            res.statusCode = 502;
            res.end('{}');
        }
    });
}
export default defineConfig({ plugins: [react(), { name: 'market-history', configureServer: install, configurePreviewServer: install }] });
