<p align="center"><img src="favicon.svg" width="76" alt="SleeperReplay logo"></p>

# SleeperReplay

**Replay your fantasy football season.** See where your draft hit, which trades paid off, how injuries affected your roster, and how much your schedule mattered.

[**Launch SleeperReplay →**](https://sleeperreplay.vercel.app/)

SleeperReplay is an unofficial, read-only analytics dashboard for NFL fantasy football leagues on Sleeper. It combines actual season results with retrospective decision analysis and deterministic what-if replays. No Sleeper login or API key is required.

## Getting started

1. Enter a Sleeper username (with or without @).
2. Choose a season and select a league.
3. Explore the season summary and six analysis tabs. Filter by manager and sort supported metrics to compare teams, players and transactions.

Redraft, keeper and dynasty leagues can be discovered. Both snake and auction drafts are supported. The dashboard adapts to desktop and mobile screens.

Share a specific league using a URL of the form:

```text
https://sleeperreplay.vercel.app/?username=YOUR_USERNAME&season=2026&league=LEAGUE_ID
```

## What you can explore

| Tab | Questions it answers | Key metrics |
| --- | --- | --- |
| Luck & season | Did my record reflect my team's performance or my schedule? | Actual record, expected wins, luck index, close wins/losses, hard losses, soft wins, weekly scores |
| Injuries | Who had the most costly injury burden? | Documented unavailable player-weeks, affected players, estimated points at risk |
| Draft | Who drafted well, and did that translate into actual results? | Draft capital, credited starter points, observed production, position-relative value score, actual team points, points rank, H2H placement |
| Trades | Which deals helped or hurt each manager? | Received and sent starter points, realized point differential, estimated lineup points and wins from individual trade replays |
| No-trade replay | What might the standings look like if nobody traded? | Actual vs replay record and placement, point and win changes, flipped matchups |
| Waivers | Who found the most productive free agents and waiver pickups? | Successful acquisitions, FAAB spent, starts, starter points, points per acquisition |

Season summaries and awards highlight notable outcomes, including draft bargains, disappointments and trade wins/losses. Auction leagues also show starter points per dollar.

## How the numbers work

### Schedule luck

For each completed head-to-head week, expected wins equal the fraction of other scoring teams that a manager would have beaten, with half credit for ties.

**Luck index = actual H2H wins − expected H2H wins.**

A positive number indicates more wins than expected against a schedule-neutral opponent; a negative number indicates fewer. Byes are excluded from the luck difference. All-play winning percentage can include scored bye weeks.

H2H placement uses winning percentage followed by points for. All-play placement uses all-play winning percentage followed by points for. These rankings are not intended to reproduce division rules, extra median matchups, commissioner seeding or playoff brackets.

### Draft performance

- **Starter points:** actual points from recorded starts attributed to the drafting manager, until a later inbound acquisition supersedes the draft on that roster.
- **Observed points:** weekly player production observed on any league roster, counted once per week. Unrostered weeks are missing, not zero.
- **Value score:** observed production percentile minus draft-capital percentile among comparable players at the same position. Capital is based on auction spend or snake pick order. Positive values indicate bargains; minimum coverage is three comparable players and four observed weeks (or all completed weeks).
- **Actual points:** recorded team scoring across completed regular-season weeks, including contributions from all acquisition sources and scoring overrides.
- **Points rank / actual placement:** league-wide points rank and H2H placement, respectively, even when filtering to one manager.

Draft-attributed points are realized contributions, not preseason expected points or a measure of causal draft ROI.

### Trades and acquisition attribution

Each actual starter-week is credited once to the latest known inbound draft, trade, waiver or other acquisition for that player and roster. Transaction leg and completion time establish ordering. Reacquiring a player starts a new stint.

Received points are the starter points credited to a trade acquisition; sent points are the corresponding points credited to the destination manager. Their difference is descriptive realized production, not incremental lineup value. Individual trade cards separately show modeled point and win impact when available.

Future picks and FAAB transfers are displayed but not assigned player-point or market values.

### Counterfactual trade replay

The replay engine estimates the effect of reversing a single trade (Trades) or all trades (No-trade replay):

1. Start from recorded weekly roster snapshots and reverse the relevant trades in reverse chronological order.
2. Restore a transferred player only if still held by the receiving team, preserving recorded non-trade acquisitions and drops.
3. Select legal lineups for both actual and restored rosters using the prior four observed games, with a position-median fallback and actual starters as a tiebreaker.
4. Score both modeled lineups using observed points for that week. Add the modeled score difference to the actual team score.
5. Recompute results against the same recorded head-to-head schedule.

**This is a deterministic scenario estimate, not a Monte Carlo simulation or a reconstruction of what managers would actually have done.** It holds the schedule and non-trade decisions fixed, and uses a consistent lineup policy to isolate modeled roster effects. Missing scores are not imputed. Individual trade effects are not additive.

### Injury burden

bundled, compressed public data snapshots covering 2017–2026 from [nflverse injury reports](https://github.com/nflverse/nflverse-data/releases/tag/injuries), [weekly rosters](https://github.com/nflverse/nflverse-data/releases/tag/weekly_rosters), and [NFL schedule](https://github.com/nflverse/nfldata), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The project transforms these sources to per-week Out designations (2017+), and for 2024+ injury reserve/PUP designations on scheduled games; roster availability data can lag. Count only observed rostered player-weeks with zero/missing fantasy points and a documented designation. **Estimated points at risk** = healthy weekly fantasy-point average × healthy start rate × unavailable weeks. Requires two healthy observed weeks. This is not actual points lost or a complete injury history, and does not include midgame injuries with positive production. The source/coverage is displayed in the app; missing years are not scored. Refresh the snapshots with `python scripts/refresh_injuries.py --seasons 2026` (no dependencies). The data is a dated snapshot, not a live feed. The **Refresh NFL injury data** GitHub Actions workflow checks for updates every Tuesday and Friday from September through January (January uses the preceding NFL season year), caps coverage at Week 18, preserves previous snapshots if the source regresses, and commits only actual changes. It can also be run manually for a selected season from the Actions tab. No Sleeper league information is bundled.

### Waiver performance

Completed waiver and free-agent additions count toward acquisitions; failed claims do not. FAAB is the recorded successful bid amount. Starter points and appearances are credited during the acquisition stint. Points per claim measures realized starter production per acquisition, not hypothetical replacement value.

## Data coverage and limitations

- Only completed regular-season weeks are analyzed; playoff outcomes and unfinished weeks are excluded.
- Sleeper matchup points reflect league-specific scoring. Commissioner score overrides may differ from the sum of attributed individual starter points.
- Midweek trades, lineup locks, missing historical transactions, commissioner moves, co-managed teams and dynasty carryovers can make acquisition attribution ambiguous. Unclassified starts are grouped as inherited/unknown or other.
- Historical player points are limited to observed league-rostered weeks. No archived preseason projections, historical dynasty market values or complete NFL injury histories are assumed.
- Replays do not model alternate waiver decisions, downstream trade dependencies, manager behavior, or future draft-pick value. Injury estimates are points at risk, not measured points lost.

The goal is to distinguish observed outcomes from modeled estimates, rather than claim that hindsight establishes the best decision at the time.

## Technical architecture

A static HTML/CSS/JavaScript ES-module application. League data is fetched directly from the public [Sleeper API](https://docs.sleeper.com/) and calculations run in the browser. No application backend, database or API credentials are needed.

| Path | Responsibility |
| --- | --- |
| `index.html`, `style.css` | Responsive interface, branding and layout |
| `src/api.mjs` | Sleeper API client, request caching, bounded concurrency, retries and season coverage |
| `src/analysis.mjs` | Standings, schedule luck, draft and transaction attribution |
| `src/replay.mjs` | Deterministic roster and lineup replay; injury analysis |
| `src/summary.mjs` | Season summary calculations |
| `src/sort.mjs` | Numeric sorting utilities |
| `src/app.mjs` | League navigation, dashboard rendering, filters and methodology |
| `data/` | Compressed public injury snapshots |
| `scripts/refresh_injuries.py` | Injury snapshot refresh |
| `test/` | Deterministic analysis, replay, season, sorting and summary tests |

## Local development

Requires Node.js 20+ for tests and Python 3 for the local static server.

```bash
git clone https://github.com/sxxu/sleeperreplay.git
cd sleeperreplay
npm install
npm test
npm run dev
```

Open [http://localhost:8000](http://localhost:8000). The application uses real public Sleeper data; test fixtures are synthetic.

## Deployment

The production site is hosted on [Vercel](https://sleeperreplay.vercel.app/).

- **Vercel:** import the repository, select the Other framework preset, leave the build command empty and serve the repository root.
- **GitHub Pages:** deploy from the `main` branch and root directory.

No environment variables are required for the core dashboard.

## Privacy and data sources

League analysis runs in the browser; the project does not maintain a database of league results or user profiles. The selected username and league ID appear in shareable URLs. The site includes Vercel Web Analytics instrumentation; see [Vercel's analytics privacy documentation](https://vercel.com/docs/analytics/privacy-policy).

SleeperReplay is an unofficial, non-commercial project and is not affiliated with Sleeper or the NFL. See the [Sleeper API documentation](https://docs.sleeper.com/) for API terms; commercial use requires contacting Sleeper. Bundled nflverse-derived injury data is attributed above under CC BY 4.0.
