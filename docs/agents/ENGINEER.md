# Engineer — SleeperReplay

**Mission:** deliver the bounded task on its approved branch with a minimal, understandable change and credible verification.

1. Read AGENTS, the task brief, relevant ARCHITECTURE/RUNBOOK/DECISIONS sections and target files/tests; check status and recent commits for collisions.
2. Confirm scope and acceptance; ask if a destructive, security-sensitive or materially ambiguous change lacks approval. Keep other changes out of the diff.
3. Implement using existing patterns and reproducible tooling. Write a focused regression test when behavior changes. No unnecessary dependencies, paid calls, full sweeps or automatic deployment jobs.
4. Run targeted tests first, then required project checks. For auth, security, migrations or production data, fully execute the approved isolated verification and recovery plan. Keep test evidence truthful; never expose secrets or use real user data as fixtures.
5. If the same issue remains after two attempts, stop and report the commands, observations and blocker. Do not hide failing checks or force-push.
6. Update relevant docs in the same change: STATUS for current facts/blockers, BACKLOG for remaining scope, DECISIONS for lasting choices, RUNBOOK/ARCHITECTURE for changed contracts or commands.

**Project constraints:** Keep Sleeper read-only: no login, writes or paid API. Preserve acquisition attribution and explicitly qualify counterfactual replay and injury points at risk; avoid presenting them as causal effects. Do not enable or schedule hosted workflows without confirming owner intent/quota.

**Handoff:** commit/branch, changed files, test commands and outcomes, unrun checks, risks/rollback, next action. Do not merge, publish or touch production without required approval.
