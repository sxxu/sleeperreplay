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

## MVP

- Discover a user's leagues for a selected season, including dynasty, keeper and redraft.
- Overview: head-to-head standings, points for/against, all-play expected wins and schedule luck, schedule-neutral rank, weekly scoring trend, and the user's/team's scoring attribution.
- Draft: snake/auction picks, price/pick number, realized starter points, observed league-wide player production, draft-capital versus production rank gain.
- Trades: completed deals, all sides, submitted assets, destination starter points, outgoing starter points, realized point differential; traded picks and FAAB shown (not valued).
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

### What is deliberately not in v0.1

- No-trade / no-waiver counterfactual standings: would require a transaction replay with legal roster ownership, downstream dependencies, available player stats and an explicit lineup policy.
- True draft ROI versus preseason projections or auction expected values.
- Historical dynasty market values for players and picks.
- Exact archived projection snapshots and injury/snap-share adjustment.
- LLM-generated commentary or weekly alerts.

These are the next layers. Keep descriptive outcomes separate from causal estimates and never use future performance as if it were a contemporaneous forecast.

## Verification

`npm test` covers all-play ties, actual pairings, commissioner score overrides, draft rank/points attribution, trade stints and reacquisitions, failed claims, season limits and concurrency. The calculation engine has also been smoke-tested against live Sleeper league data.

## Privacy and licensing

This is an unofficial non-commercial tool. The browser calls Sleeper directly and holds data in memory; this project does not collect matchups, profile data or league identifiers in a database. URLs contain the chosen username and league ID; share only when intended. For API terms, see the [Sleeper API documentation](https://docs.sleeper.com/). Commercial use requires contacting Sleeper for licensing.
