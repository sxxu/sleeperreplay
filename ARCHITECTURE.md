# Architecture — SleeperReplay

- `index.html`, `style.css`, `src/app.mjs`: static dashboard. `src/api.mjs`: read-only Sleeper data access.
- `src/analysis.mjs`, `replay.mjs`, `summary.mjs`, `story.mjs`, `sort.mjs`: deterministic metrics, positional replays, season stories and ordering.
- `data/`: injury snapshots; `scripts/refresh_injuries*.py`: guarded refresh.
- `test/`: Node tests for analysis, replay, season, sort and summary. No application server/database is defined here; Vercel hosts the static site.
- README documents metric definitions, inputs, attribution and limitations.

## Invariants

Keep Sleeper read-only: no login, writes or paid API. Preserve acquisition attribution and explicitly qualify counterfactual replay and injury points at risk; avoid presenting them as causal effects. Do not enable or schedule hosted workflows without confirming owner intent/quota.

For current delivery status see [STATUS.md](STATUS.md). Update this page when responsibilities, data flows or dependencies materially change. Avoid treating open proposals as implemented architecture.
