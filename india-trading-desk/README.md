# Trading Desk — India

A live dashboard for Indian markets, plus a reference page on costs, taxes and trade selection.

- `index.html` — the dashboard: indices, sector performance, chart, watchlist, portfolio P&L, price alerts, global cues.
- `reference.html` — static reference: source directory, screening recipes, buy / don't-buy framework, cost & tax tables, position sizer.
- `netlify/functions/market.mjs` — the market data proxy the dashboard depends on.

## Why there's a serverless function

The browser cannot fetch market data directly. Yahoo's endpoints send no CORS headers, and
NSE's website is not a public API. So the page calls its own `/api/market`, which fetches
server-side and returns clean JSON.

The function also handles three things a naive client-side version gets wrong:

- **Batching** — upstream 400s above ~20 symbols per request, so it chunks at 15.
- **Bad-ticker isolation** — one invalid symbol fails an entire batch. On chunk failure it
  retries symbol-by-symbol, so a typo in your watchlist doesn't blank the dashboard. Symbols
  that genuinely don't resolve come back in `unresolved` and are shown as such in the UI.
- **Caching** — 30s in-memory plus edge cache headers, so the dashboard open in five tabs
  doesn't mean five times the upstream traffic.

## Deploy

Needs a real Netlify deploy — functions don't run from a `file://` page.

**From git:** connect the repo, set base directory to `india-trading-desk`. `netlify.toml`
handles publish dir and functions dir. No build command, no dependencies.

**Drag and drop:** drag the folder onto <https://app.netlify.com/drop>. Include the
`netlify/` directory and `netlify.toml` or the dashboard will load with a red banner and no data.

**Locally:** `netlify dev` from this directory.

If the endpoint is unreachable the page says so explicitly rather than sitting empty.

## Data honesty

The feed is **delayed — assume ~15 minutes during market hours** — and the header shows the
age of the last tick at all times. It is fine for monitoring positions, watching sectors and
running alerts. It is not fine for execution decisions. Your broker's terminal is the only
price you actually transact at.

Yahoo's free endpoints are unofficial and occasionally return gaps or bad ticks. Listed symbols
also change: Tata Motors became `TMPV` after its demerger and `TATAMOTORS.NS` no longer
resolves at all. The dashboard surfaces unresolved tickers instead of hiding them.

Watchlist, holdings and alerts live in `localStorage` only. Nothing is uploaded; clearing site
data erases them.

## Symbols

Bare NSE tickers get `.NS` appended automatically (`INFY` → `INFY.NS`). Anything starting with
`^` (indices) or containing `=` (FX, futures) passes through unchanged. Useful ones:
`^NSEI` Nifty 50, `^BSESN` Sensex, `^NSEBANK` Bank Nifty, `^INDIAVIX` India VIX,
`INR=X` USD/INR.

## Maintenance

The dashboard's symbol lists (`INDICES`, `SECTORS`, `GLOBAL`) are at the top of the inline
script in `index.html`. Upstream symbol coverage drifts — if a tile goes blank, probe the
ticker against `/api/market?symbols=X` first.

Content in `reference.html` that goes stale, fastest first:

- **Statutory rates** — STT, stamp duty, capital gains. Change at the Union Budget, 1 Feb.
  STT on F&O last changed 1 April 2026.
- **Expiry days** — NSE Tuesday / BSE Thursday since September 2025.
- **SEBI loss statistics** — updated studies publish roughly annually.

Educational and monitoring use. Not investment advice.
