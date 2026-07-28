# The Part-Time Trader's Desk — India

A single-file, dependency-free reference page for someone who trades Indian markets around a
day job: source directory, screening recipes, a buy / don't-buy framework, cost and tax
reference, and two calculators (position sizer, cost & break-even).

## Deploy

**Drag and drop:** drag this folder onto <https://app.netlify.com/drop>. Nothing to build.

**From git:** connect the repo in Netlify, set the base directory to `india-trading-desk`.
`netlify.toml` handles the rest. No build command, no dependencies.

## Structure

Everything is in `index.html` — markup, CSS, and JS inline. No external requests, no fonts,
no analytics, so it works offline and there is nothing to break.

## Maintenance

Content that goes stale, roughly in order of how fast:

- **Statutory rates** (§07) — STT, stamp duty, capital gains. Change at the Union Budget, 1 Feb.
  STT on F&O last changed 1 April 2026.
- **Expiry days** (§08) — NSE Tuesday / BSE Thursday since September 2025; SEBI has moved these before.
- **SEBI loss statistics** (§01) — updated studies publish roughly annually.
- **Source links** (§03) — exchange URLs get reorganised periodically.

The calculator rates live in the `RATES` object in the inline script, near the bottom of
`index.html`.

Educational content only, not investment advice. The disclaimer at the end of the page says so
in full; keep it there.
