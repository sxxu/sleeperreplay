# Status — SleeperReplay

Snapshot: 2026-12-23, reviewed repository main at `a15142f42618`. This is source/PR evidence, not a live production or device check. Refresh after substantial changes; do not infer deployment state from GitHub alone.

## Current state

Recent main changes include position-aware trade replay, manager impact rankings, metadata/social previews and automated injury snapshot refresh. At the owner's request the scheduled trigger was removed from main on 2026-12-23; only manual workflow dispatch remains. The workflow source was read back and verified. Do not re-enable or dispatch without owner approval. Injury snapshots are dated and require a local or approved manual refresh.

## Recent main changes

- `a15142f` Document manual-only injury refresh
- `ce6fa38` Disable scheduled injury refresh

- `bb172e0` Refresh NFL injury data
- `2f882f6` Automate NFL injury snapshot refresh through Week 18
- `e8c5a8f` Improve search metadata and add branded social link previews
- `3297120` Standardize trade dashboard on position-aware replay and add manager impact rankings
- `a00b946` Use joint replay trade impact in executive summary

## Open pull requests at snapshot

Documentation PR #3 is open.

## Next session

Start with current branch + PR state and [BACKLOG.md](BACKLOG.md). Replace stale observations when new evidence exists. No app code, deployments, runtime tests or external services changed during this documentation baseline.
