# Runbook — SleeperReplay

## Local development and verification

`npm ci`, `npm test`, `npm run dev` (Python static server at localhost:8000). Verify summary, six tabs, manager sort/filter, season selector, sharing and mobile layout against synthetic or public league data. For injury refresh inspect `scripts/refresh_injuries_safe.py` and workflow arguments before running locally; validate season and snapshot diff, the workflow is manual-only and must not be dispatched or rescheduled without owner approval. Check static assets/social metadata after approved Vercel deployment; revert the commit if needed.

## Release and incident handling

1. Confirm intended branch, diff, permissions and environment; favor local evidence and preview before production. Use existing repository release rules.
2. Record expected outcome and exact checks. Authentication, security, migrations and data changes require an isolated rehearsal, recovery/rollback plan, and proper approval.
3. Stop at a failed mandatory check, unexpected spend or any uncertainty about production data. Keep evidence redacted; after two unsuccessful repair attempts report blocker/owner action.
4. After approval and actual release, report deployed revision, smoke result and any outstanding checks. Do not mark a deployment verified based on a passing local build.
