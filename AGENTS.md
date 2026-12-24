# SleeperReplay — agent operating guide

Unofficial read-only fantasy football analytics and counterfactual season replay for Sleeper leagues.

## Start here

Read this file, [STATUS.md](STATUS.md) and the relevant section of [BACKLOG.md](BACKLOG.md). For code work, open [ARCHITECTURE.md](ARCHITECTURE.md) and only the relevant source/tests; use [RUNBOOK.md](RUNBOOK.md) for commands and [DECISIONS.md](DECISIONS.md) when a choice has lasting impact. 

## Roles and routing

| Role | Accountability | Instructions |
|---|---|---|
| Engineering Manager (EM) | Scope, priority, task routing, acceptance criteria, cost, handoff | [EM](docs/agents/EM.md) |
| Technical Lead (TL) | Design, risk, review, verification plan, technical decisions | [Tech Lead](docs/agents/TECH_LEAD.md) |
| Engineer | Minimal implementation, targeted tests, evidence and documentation | [Engineer](docs/agents/ENGINEER.md) |

Use one role per task; a single assistant can wear all three hats sequentially. For routine changes, keep planning and review proportional; for high-risk changes, use a distinct review when available and authorized. A role is guidance, not authority to spawn agents, run paid API calls, change infrastructure or land changes. No runtime orchestration configuration is installed by this documentation.

## Operating rules

- Repository documents and current source are authoritative. Check current branch, changes and relevant files first. Do not reconstruct the entire project from chat history or scan broadly without a specific reason.
- Batch compatible low-risk changes. Separate authentication, security, database migrations and production data work; use isolated test data and verify recovery before any approved mutation. Avoid unnecessary infrastructure, dependencies, scheduled jobs and model usage.
- Prefer smallest sufficient model/effort; choose deeper reasoning for risky architecture, security or unresolved bugs. Use deterministic scripts and focused tests, reuse valid evidence tied to the current change, and do not re-run a successful check without a reason.
- Keep work scoped to acceptance criteria. After two unsuccessful repair attempts, stop, document attempts and blocker, and ask the owner. Do not quietly waive a mandatory test or claim unrun checks passed.
- Prefer reviewable feature branches. Never force-push, overwrite existing work, alter production resources, or publish/release without required approval. Follow any stricter existing repository policy and budget.
- Do not put secrets, raw user data or personal information into docs, issues, logs, commits or fixtures. Public repo docs must remain public-safe.
- Finish with: what changed, what was actually verified (command, result, scope), and what's open. Update STATUS, BACKLOG or DECISIONS only where future work needs the information. Keep entries short and factual.

## Project-specific constraints

Keep Sleeper read-only: no login, writes or paid API. Preserve acquisition attribution and explicitly qualify counterfactual replay and injury points at risk; avoid presenting them as causal effects. Do not enable or schedule hosted workflows without confirming owner intent/quota.
