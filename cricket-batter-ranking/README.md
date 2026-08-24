# Test Batter Ranking — site

A static site ranking men's Test batters who debuted in or after 2008, built from
Cricsheet ball-by-ball data (2001–2026: 881 Tests, 1.7M deliveries, 32,357 batter-innings).

## Running it

No build step. Serve this directory:

    python3 -m http.server 8000    # then open http://localhost:8000

For Netlify, point the publish root at this directory (`netlify.toml` here does that),
or drag its contents into a manual deploy.

## The tabs

- **Rankings** — the composite, with an adjustable factor-weight panel (see below)
- **Player profile** — factor fingerprint, region map, pace/spin, entry context, trajectory
- **Explore** — any two factors scattered against each other
- **Entry context** — runs by the team score on the board at the batsman's arrival
- **About** — method, factors and weights

## Adjustable weights

The composite is a weighted blend of eleven 0–100 factor scores, rescaled 0–100 within
the cohort. Since there is no objectively correct trade-off between (say) a big away
hundred and ten years of volume, the weights are exposed in the UI. Presets:

| Preset | Rewards |
|---|---|
| Original | the shipped weighting |
| Peak quality | batting quality in hard conditions; volume near-zero |
| Weight of runs | accumulated output and match impact |
| Adversity | collapses, away, strong attacks, bad pitches, fourth innings |
| Equal | every factor alike |

The `Δ` column shows movement against the original weighting. Note that discounting
volume flatters short, hot careers — the ≥80 innings cohort is the check on that.

`data/rankings.json` carries each player's per-factor `scores` (post-transform, the
basis the composite uses) and `raw` display values, so re-weighting is done entirely
client-side.

## Status / what is missing

This site was recovered from an archived build after the working container was
reclaimed with unpushed work on it. Recovered and current: the five tabs above and
their data. **Not** recovered, and needing a pipeline re-run to rebuild:

- the **Impact** tab (`data/impact.json`)
- the **Generations** tab (`data/crossera.json`) — the cross-era 1989–2026 comparison
  putting pre-2001 batsmen on one adjusted-average benchmark with the moderns
- the analysis scripts and the paper

Both rebuilds depend on re-fetching public sources (Cricsheet, and ESPNcricinfo
scorecards for 1989–2000), so they are reproducible rather than lost outright.
