# SleeperReplay

A small, read-only retrospective dashboard for any NFL fantasy league on Sleeper. Find your leagues by username and season, then explore a league's regular-season results, draft returns, trades and waivers.

## Run locally

The MVP is a dependency-free static web app (HTML, CSS and JavaScript ES modules). Use Node 20+ for tests and Python 3 to serve the files locally.

```bash
npm test
npm run dev
```

Open http://localhost:8000, enter any Sleeper username (with or without @) and choose the season. Select a league. The browser fetches real data directly from Sleeper; there is no login, API key, database, backend or mock data.

## Deploy

- **GitHub Pages:** enable Pages under repository Settings, choose "Deploy from a branch", select `main` and `/ (root)`.
- **Vercel:** import the repository, choose the **Other** framework preset, leave the build command empty and serve the repository root (no framework or build is required).

No environment variables. Shareable URLs use `?username=...&season=...&league=...`.

## MVP features

- Discover a user's leagues for a selected season, including dynasty, keeper and redraft.
- Luck & season: actual record, expected wins, luck index, close results, injury burden and estimated record without trades.
- Draft: snake/auction picks, price/pick number, realized starter points, observed league-wide player production, draft-capital versus production rank gain.
- Trades: completed deals, all sides, actual starter returns and estimated score/record changes if a trade were reversed; traded picks and FAAB shown (not valued).
- No-trade replay: estimated alternate standings with actual schedules and recorded non-trade moves.
- Injury analysis: documented unavailable player-weeks and estimated injury burden using public snapshots.
- Waivers: successful waiver/free-agent acquisitions, player additions/drops, bid, realized starter points, manager leaderboard.
- Filter by manager and sort the tables. Mobile layouts, loading/error states and share links.

## Implementation

`src/api.mjs` — public Sleeper API client, bounded concurrency, in-memory request caching, retry/backoff and regular-season window.

`src/analysis.mjs` — pure calculation engine operating on raw league snapshots.

`src/app.mjs` — accessible, responsive dashboard and league navigation.

`test/analysis.test.mjs` — deterministic calculation tests with synthetic fixtures; no user's league data is checked into this repository.

## Data & methodology

We retrieve league settings, rosters, users, completed draft picks, completed regular-season matchup rows, and transaction logs. The player catalog maps IDs to names. Matchup scores already respect the league's scoring rules. A league can use any number of QB/RB/WR/TE/FLEX/SF/K/DST slots; no lineup assumptions are necessary for realized starter points.

### Schedule luck

For each completed week, expected H2H wins = (# opponents with a lower score + 0.5 × # tied opponents) / (# other scoring teams). Sum over paired weeks; actual H2H wins include half credit for ties. Luck = actual H2H wins minus expected H2H wins. Byes are excluded from the luck difference. All-play winning percentage also includes scored bye weeks when applicable. All-play standings rank by winning percentage, then PF.

H2H ranks are calculated as H2H winning percentage, then PF. They intentionally do not reproduce division-based standings, extra median matchups, commissioner seeding, or playoff brackets.

### Draft return

- Starter points: points from observed starts credited to the drafting manager, until a later inbound acquisition on that roster supersedes the draft. Pending drafts are excluded.
- Observed production: sum of reported weekly player points when a player appears on any league roster, counted once per week. Unrostered weeks are missing, not guessed.
- Rank gain = capital rank minus observed production rank, within a single draft, restricted to picks having observed production. Auction price or snake pick order define capital rank (highest spend / earliest pick first); tied ranks are averaged. Positive means better observed production than draft cost rank. This is descriptive, not position-adjusted or injury-adjusted expected value.

### Trades and waivers

For each actual starter-week, find the latest known inbound draft, trade, waiver or other acquisition for that player and roster (Sleeper transaction leg, then completion time). The team receives that starter credit exactly once. A re-acquisition creates a new stint. Incoming and outgoing player points on a trade use only the subsequent starter contribution credited to each trade acquisition. The difference is a realized production comparison, not incremental team value. A player who is traded away again stops contributing to that stint. No hypothetical roster slots or replacement points are assumed.

Failed waiver claims are ignored; FAAB uses recorded successful bid amounts, not a current budget inference. Future picks and trade FAAB are displayed but not priced.

Historical transaction timing can differ from kickoff/lineup lock; midweek deals, pre-draft keepers, commissioner moves, past-season dynasty holdings, changes in ownership, and incomplete logs can make attribution ambiguous. Unclassified starter points are grouped as inherited/unknown. Commissioner-adjusted game totals may differ from attribution totals. We do not infer injuries from zero scores.

### What was deliberately not in v0.1 (historical context)

- No-trade / no-waiver counterfactual standings: would require a transaction replay with legal roster ownership, downstream dependencies, available player stats and an explicit lineup policy.
- True draft ROI versus preseason projections or auction expected values.
- Historical dynasty market values for players and picks.
- Exact archived projection snapshots and injury/snap-share adjustment.
- LLM-generated commentary or weekly alerts.

v0.2 adds constrained trade replays and historical injury reporting; the other items remain future work. Keep descriptive outcomes separate from causal estimates and never use future performance as if it were a contemporaneous forecast.

## Verification

`npm test` covers all-play ties, actual pairings, commissioner score overrides, draft rank/points attribution, trade stints and reacquisitions, failed claims, season limits and concurrency. The calculation engine has also been smoke-tested against live Sleeper league data.

## Privacy and licensing

This is an unofficial non-commercial tool. The browser calls Sleeper directly and holds data in memory; this project does not collect matchups, profile data or league identifiers in a database. URLs contain the chosen username and league ID; share only when intended. For API terms, see the [Sleeper API documentation](https://docs.sleeper.com/). Commercial use requires contacting Sleeper for licensing.

## Season replay updates (v0.2)

Overview prioritizes **Luck Index** (actual H2H wins minus schedule-neutral expected wins), close wins/losses and above-median losses / below-median wins. Draft awards adapt to auction or pick-order formats; value score compares same-position capital percentiles with observed season production, with minimum data coverage. Auction-only points per dollar is based on actual credited starts.

**Trade Replay:** reverse selected trades on recorded weekly roster snapshots, in reverse chronological order. Reassign a transferred player only if still held by the receiving team; preserve recorded other acquisitions/drops. Select legal lineups for actual and restored rosters using the prior four observed games (position-median fallback; actual starters as tie-break), score both with actual week points, and add the difference to actual team score. Recompute the same H2H schedule. This estimates roster effects while controlling for the lineup policy; it does not re-simulate downstream decisions, playoff seeding, median games, future picks, or market value. One-trade effects are not additive. Missing scores are excluded, not imputed. The model uses historical weekly snapshots and pre-week form, not historical projections.

**Injury burden:** bundled, compressed public data snapshots covering 2017–2026 from [nflverse injury reports](https://github.com/nflverse/nflverse-data/releases/tag/injuries), [weekly rosters](https://github.com/nflverse/nflverse-data/releases/tag/weekly_rosters), and [NFL schedule](https://github.com/nflverse/nfldata), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The project transforms these sources to per-week Out designations (2017+), and for 2024+ injury reserve/PUP designations on scheduled games; roster availability data can lag. Count only observed rostered player-weeks with zero/missing fantasy points and a documented designation. Estimated points at risk = healthy weekly fantasy-point average × healthy start rate × unavailable weeks. Requires two healthy observed weeks. This is not actual points lost or a complete injury history, and does not include midgame injuries with positive production. The source/coverage is displayed in the app; missing years are not scored. Refresh the snapshots with `python scripts/refresh_injuries.py --seasons 2026` (no dependencies). The data is a dated snapshot, not a live feed. No Sleeper league information is bundled.
