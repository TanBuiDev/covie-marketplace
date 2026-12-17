# Historical Audit & Acceptance Archive Index (2026-10)

> This compact index replaces ~1.05 MB of superseded October 2026 per-turn audit/acceptance dumps and duplicate legacy specs. Every original file remains intact in Git history (`bbb95d82` and earlier) and in [main-handoff-2026-10-19.md](file:///e:/WebApp/CoVie/docs/operations/main-handoff-2026-10-19.md).

## 1. October 2026 Backend Audit Summary (Superseded by 2026-12-17 Final Regression)

- **Removed superseded logs (`~439 KB`):**
  - `docs/backend-audit-2026-10-09.md` (`163 KB`)
  - `docs/backend-dynamic-contract-inventory-2026-10-09.md` (`82 KB`)
  - `docs/backend-evidence-matrix-2026-10-11.md` (`36 KB`)
  - `docs/backend-operational-gates-2026-10-12.md` (`40 KB`)
  - `docs/backend-progress-files-2026-10-12.csv` (`91 KB`)
  - `docs/backend-progress-review-2026-10-12.md` (`29 KB`)
- **Key durable fixes already merged in `main`:**
  - STAFF inventory location scoping & membership revocation enforcement.
  - Inventory bulk per-item error boundary (preventing `UnexpectedRollbackException` 500s).
  - Cart remove abandonment fix (abandon only when truly empty) & concurrent add serialization via user row lock.
  - Order deadlines (`NO_SHOW_CONTESTED`, delivery issue stock commit, issue resolution on completion), Need creation flush/DTO alignment & rank cursor `real` cast.
  - Admin last-active-admin concurrency lock, deterministic timestamp+`id` pagination tie-breaking, target locks & per-item moderation bulk boundaries.
  - Setting override `409` conflict mapping, missing `Idempotency-Key` `400` validation across review/report/admin commands, media cleanup/quota locking, retention pooled-connection advisory lock ownership, Base64 HMAC key byte-length validation, storage HTTPS/IPv6 loopback guard, and Nginx `Forwarded` header clearing.
- **Current authoritative backend baseline:** **`1,241` tests, `0` failures, `0` errors, `19` opt-in skips** on `V042` (2026-12-17, see [docs/admin-console-v2/PROGRESS.md](file:///e:/WebApp/CoVie/docs/admin-console-v2/PROGRESS.md)).

## 2. October 2026 Project Acceptance Logs (Superseded)

- **Removed superseded logs (`~462 KB`):**
  - `docs/operations/project-acceptance-commerce-ops-2026-10-19.md` (`217 KB`)
  - `docs/operations/project-acceptance-foundation-2026-10-19.md` (`140 KB`)
  - `docs/operations/project-acceptance-delta-01-05-2026-10-20.md` (`51 KB`)
  - `docs/operations/project-acceptance-extensions-2026-10-19.md` (`28 KB`)
  - `docs/operations/project-acceptance-delta-06-10-2026-10-20.md` (`16 KB`)
- **Retained authoritative summary:** [docs/operations/main-handoff-2026-10-19.md](file:///e:/WebApp/CoVie/docs/operations/main-handoff-2026-10-19.md) and [docs/operations/migration-lineages.md](file:///e:/WebApp/CoVie/docs/operations/migration-lineages.md).
- **Retained open production/external boundaries:** live Google OAuth credentials, live host HTTPS/Nginx binary `-t` on target server, live monitoring/alerting targets, and explicit Owner sign-off remain required before any production release.

## 3. Superseded Legacy UI & Brand Artifacts

- **Removed `docs/CoVie-brand-foundation-spec-v1.0.md` (`30 KB`):** superseded by `docs/CoVie-brand-foundation-spec-v1.1.md` and the current approved **Concept D: Signature Flow** brand system (`docs/refactor/signature-flow-brand-integration.md`).
- **Removed `docs/plans/button-system-audit-and-migration-plan.md` (`152 KB`):** auto-generated legacy `apps/web` button inventory table; can be regenerated at any time with `node scripts/audit-buttons.mjs` (now outputs to `.local/button-system-audit.md` if run).
- **Untracked heavy UI review screenshots & videos (`docs/refactor/evidence/`, `40.56 MB`, 77 files):** archived locally under ignored `.local/refactor-evidence-archive/` and retained in Git history (`bbb95d82`) so the repository stays lean while all Markdown reports in `docs/refactor/*.md` remain tracked.
