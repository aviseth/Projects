/**
 * Market data proxy.
 *
 * The browser cannot call market data APIs directly: Yahoo's endpoints send no
 * CORS headers, and NSE's site is not a public API at all. This function sits in
 * between — it fetches server-side, normalises the response, and serves it to the
 * page with CORS open.
 *
 * It also does the two things a naive client-side implementation gets wrong:
 * batches symbols (the upstream caps a request at ~20) and caches, so a dashboard
 * left open on five tabs does not turn into five times the upstream traffic.
 *
 * GET /api/market?symbols=^NSEI,RELIANCE.NS&range=1d&interval=5m
 */

const UPSTREAM = 'https://query2.finance.yahoo.com';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const CHUNK_SIZE = 15;      // upstream 400s somewhere above 20
const MAX_SYMBOLS = 90;     // cap what one caller can ask for
const TTL_MS = 30_000;      // during market hours the feed is delayed anyway
const SPARK_POINTS = 70;    // downsample; the page draws a ~200px sparkline

/** @type {Map<string, {at:number, quote:object}>} */
const cache = new Map();

const cacheKey = (sym, range, interval) => `${sym}|${range}|${interval}`;

function pruneCache() {
  if (cache.size < 400) return;
  const now = Date.now();
  for (const [k, v] of cache) if (now - v.at > TTL_MS * 10) cache.delete(k);
}

/** Reduce a dense series to at most `max` points, always keeping the last one. */
function downsample(values, max) {
  const clean = values.filter((v) => typeof v === 'number' && isFinite(v));
  if (clean.length <= max) return clean;
  const step = clean.length / max;
  const out = [];
  for (let i = 0; i < max; i++) out.push(clean[Math.floor(i * step)]);
  out[out.length - 1] = clean[clean.length - 1];
  return out;
}

/** Turn one upstream chart/spark result into the shape the page consumes. */
function normalise(result) {
  const meta = result?.meta;
  if (!meta || typeof meta.regularMarketPrice !== 'number') return null;

  const closes = result?.indicators?.quote?.[0]?.close ?? [];
  const price = meta.regularMarketPrice;
  const prev = typeof meta.previousClose === 'number'
    ? meta.previousClose
    : (typeof meta.chartPreviousClose === 'number' ? meta.chartPreviousClose : null);

  const change = prev == null ? null : price - prev;
  const changePct = prev ? (change / prev) * 100 : null;

  return {
    symbol: meta.symbol,
    name: meta.shortName || meta.longName || meta.symbol,
    currency: meta.currency || null,
    exchange: meta.fullExchangeName || meta.exchangeName || null,
    price,
    prevClose: prev,
    change,
    changePct,
    dayHigh: meta.regularMarketDayHigh ?? null,
    dayLow: meta.regularMarketDayLow ?? null,
    w52High: meta.fiftyTwoWeekHigh ?? null,
    w52Low: meta.fiftyTwoWeekLow ?? null,
    volume: meta.regularMarketVolume ?? null,
    // Epoch seconds of the last upstream tick. The page renders data age from
    // this — a delayed feed presented as live is how people mis-time trades.
    marketTime: meta.regularMarketTime ?? null,
    timezone: meta.exchangeTimezoneName || null,
    spark: downsample(closes, SPARK_POINTS),
    sparkFrom: result?.timestamp?.[0] ?? null,
    sparkTo: result?.timestamp?.[result.timestamp.length - 1] ?? null,
  };
}

async function fetchJson(url, signal) {
  const res = await fetch(url, {
    signal,
    headers: { 'User-Agent': UA, Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`upstream ${res.status}`);
  return res.json();
}

/** Batch path. One bad ticker 400s the whole chunk, so callers must handle failure. */
async function fetchChunk(symbols, range, interval, signal) {
  const url = `${UPSTREAM}/v7/finance/spark?symbols=${encodeURIComponent(symbols.join(','))}`
    + `&range=${encodeURIComponent(range)}&interval=${encodeURIComponent(interval)}`;
  const data = await fetchJson(url, signal);
  const out = {};
  for (const entry of data?.spark?.result ?? []) {
    const q = normalise(entry?.response?.[0]);
    if (q) out[entry.symbol] = q;
  }
  return out;
}

/** Single-symbol fallback, used to isolate a bad ticker after a chunk fails. */
async function fetchOne(symbol, range, interval, signal) {
  const url = `${UPSTREAM}/v8/finance/chart/${encodeURIComponent(symbol)}`
    + `?range=${encodeURIComponent(range)}&interval=${encodeURIComponent(interval)}`;
  const data = await fetchJson(url, signal);
  return normalise(data?.chart?.result?.[0]);
}

export default async (req) => {
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

  const url = new URL(req.url);
  const range = url.searchParams.get('range') || '1d';
  const interval = url.searchParams.get('interval') || '5m';

  const requested = [...new Set(
    (url.searchParams.get('symbols') || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  )].slice(0, MAX_SYMBOLS);

  if (!requested.length) {
    return new Response(JSON.stringify({ ok: false, error: 'no symbols requested' }), {
      status: 400,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  const now = Date.now();
  const quotes = {};
  const misses = [];

  for (const sym of requested) {
    const hit = cache.get(cacheKey(sym, range, interval));
    if (hit && now - hit.at < TTL_MS) quotes[sym] = hit.quote;
    else misses.push(sym);
  }

  const failed = [];
  if (misses.length) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 12_000);

    const chunks = [];
    for (let i = 0; i < misses.length; i += CHUNK_SIZE) chunks.push(misses.slice(i, i + CHUNK_SIZE));

    try {
      const settled = await Promise.all(chunks.map(async (chunk) => {
        try {
          return await fetchChunk(chunk, range, interval, ac.signal);
        } catch {
          // A single unsupported ticker fails the batch. Retry individually so one
          // typo in a watchlist doesn't blank the entire dashboard.
          const one = await Promise.all(chunk.map(async (s) => {
            try { return [s, await fetchOne(s, range, interval, ac.signal)]; }
            catch { return [s, null]; }
          }));
          return Object.fromEntries(one.filter(([, q]) => q));
        }
      }));

      for (const part of settled) {
        for (const [sym, quote] of Object.entries(part)) {
          quotes[sym] = quote;
          cache.set(cacheKey(sym, range, interval), { at: now, quote });
        }
      }
    } finally {
      clearTimeout(timer);
    }

    for (const sym of misses) if (!quotes[sym]) failed.push(sym);
  }

  pruneCache();

  const body = {
    ok: true,
    asOf: new Date().toISOString(),
    range,
    interval,
    count: Object.keys(quotes).length,
    unresolved: failed,
    quotes,
  };

  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      ...cors,
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=20, stale-while-revalidate=60',
    },
  });
};

export const config = { path: '/api/market' };
