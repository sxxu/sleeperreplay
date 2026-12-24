# Backlog — SleeperReplay

Initial triage 2026-12-23. Proposed priorities for owner review, not auto-authorized implementation. Reconcile current PRs/issue state before starting; avoid duplicate tickets. P0 = protect data/unblock release, P1 = next important work, P2 = follow-up.

| ID | Priority | Outcome | Acceptance evidence |
|---|---|---|---|
| SLE-01 | P1 | Review the active injury refresh workflow and quota policy; confirm whether it should remain active with the owner. | No unexpected hosted jobs or paid API; documented manual refresh alternative. |
| SLE-02 | P1 | Protect season-selection, regular-season boundaries and Week 18 handling with deterministic fixtures. | Regression tests for cutoff, missing weeks and season change. |
| SLE-03 | P2 | Expand trades/no-trade replay and injury source validation. | Replay checks preserve positions, attribution and source freshness; explain limitations. |

For new items record owner goal, priority, acceptance checks and dependencies; mark done only with a linked change and verification. Keep the active list short; use GitHub issues/PRs for detailed history.
