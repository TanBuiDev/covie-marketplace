# CoVie Project Context (`AGENTS.md`)

**Last updated:** 2026-12-17  
Operational Single Source of Truth for humans and AI agents. Keep this file concise (strictly under the **24 KB** rule-file cap so it is never truncated in context) and update it whenever project scope, safety gates, architecture, verification status, or known gaps change. Do not infer completion from a plan title, passing unit tests, or a merged branch alone.

---

## 1. Hard Safety & Operational Invariants (Non-Negotiable)

- **Repository handoff ≠ Production acceptance:** Production deployment, live payments, and production DB writes remain **NOT APPROVED / NOT DEPLOYED** without separate explicit Owner sign-off.
- **Keep gated feature flags OFF by default** in normal runtime: Social V2 authoring/video, payment/money (`PAYOS_PAYMENT_ENABLED`), billing release (`COVIE_BILLING_RELEASE_APPROVED`), reconciliation (`COVIE_BILLING_RECONCILE_ENABLED`), and enforcement/maintenance rebuild (`covie.reputation.allow-maintenance-rebuild`).
- **Database & Migration Lineage Safety (`docs/operations/migration-lineages.md`):**
  - **NEVER** write to a recovered production/demo database (`covie_demo_recovered`), **NEVER** run Flyway `repair`/`reset`, and **NEVER** modify SQL or checksums of applied migrations (`V001–V040`).
  - Place all new forward migrations (`V041+`) in `apps/api/src/main/resources/db/migration/future/` so canonical and Social lineages share them cleanly.
  - Safe legacy Billing `409` decision and separate-approval Social requirements remain in effect.
- **Zero Secrets & Hygiene:** Never commit, log, or print `.env*`, `.local/`, `infra/secrets/*.pem`, plaintext credentials, cookies, or JWT tokens. Original private backups, detached worktrees under `.local/`, and legacy stashes remain recoverable — do not destroy them.
- **Git Workflow:** Follow `.agents/rules/git-workflow.md` (work directly on `main`, split atomic commits by logical scope, run `gitleaks --staged` before push, never `git push --force`). Do not touch unrelated local services (e.g., Orvetrio Redis on port `6379`).

---

## 2. Product, Architecture & Source of Truth

CoVie is a Vietnamese local marketplace/PWA connecting buyers, verified local merchants/service providers, and administrators across products, local services, curated resale, and community buyer needs.

| Area | Current Implementation |
| --- | --- |
| **Primary Buyer / Seller / Admin Web (`apps/web-mercur`)** | Next.js 16.4.5, React 19, TypeScript, Tailwind CSS (`http://localhost:3001`) — Mercur Storefront (`Signature Flow`, Warm Ivory, `Fraunces` + `Plus Jakarta Sans`) + **Buyer Center** (`BuyerAccountShell`) + **Mercur Vendor Seller Center** (`[data-mercur-seller]` scoped, 23 routes) + **OrbynAdmin Core** (`[data-orbyn-admin]` scoped, 24 routes). |
| **Legacy Reference Web (`apps/web`)** | Next.js 16.4.6, React 19, TypeScript (`http://localhost:3000`), Vitest + Playwright harness, frozen Figma V1 baseline. |
| **Backend API (`apps/api`)** | Spring Boot 4.1.1, Java 25, Maven (`http://localhost:8081` locally; port `8080` occupied by host service). |
| **Database & Storage** | PostgreSQL 18 + PostGIS (`localhost:5433/covie`, Flyway `V042`), Redis (`localhost:6380` for CoVie; `6379` reserved by Orvetrio), MinIO S3-compatible storage (`localhost:9000`). |
| **Contracts** | OpenAPI spec at `packages/api-client/openapi/openapi.json`; generated TypeScript client in `packages/api-client/src/generated/`. Always keep synchronized after API changes. |
| **Operations & Docs** | Docker Compose, CI/CD, backup/restore, Prometheus/Alertmanager/Grafana monitoring (`infra/`, `docs/operations/`), Admin Console V2 ledger (`docs/admin-console-v2/`). |

### Authoritative Design & Policy References

- **Admin Console V2 Ledger & Locked Policies (`POL-01..POL-07`):**
  - [docs/admin-console-v2/PROGRESS.md](docs/admin-console-v2/PROGRESS.md) — Phase 01–04 `OWNER_APPROVED`; Phase 05 `OWNER_APPROVED (DEV_ONLY)` (2026-12-17).
  - [docs/admin-console-v2/PHASE05_BACKEND_BACKLOG.md](docs/admin-console-v2/PHASE05_BACKEND_BACKLOG.md) — Locked decisions: 0% commission & 0 ₫ processing fee (`POL-01`), direct buyer-to-merchant payment with no platform payouts (`POL-02`), order-linked complaints matching `/policies/returns` windows `2h/7d/48h/24h` & separate refund agreement/confirmation facts (`POL-03`), merchant-funded promotion drafts only with 0 ₫ platform budget (`POL-04`), 4 fixed Admin RBAC groups `SYSTEM_ADMIN`/`MODERATION`/`FINANCE`/`SUPPORT` (`POL-05`), self-delivery/pickup preserving `null` negotiated shipping (`POL-06`), operational reports + synchronized CSV + read-only reputation warnings (`POL-07`).
  - [docs/admin-console-v2/INVENTORY_110.md](docs/admin-console-v2/INVENTORY_110.md) — 110/110 functional IDs audited (`33 REAL_WRITE_VERIFIED`, `70 REAL_READ_VERIFIED`, `1 MOCK_DEV [N03]`, `6 DEFERRED_POLICY`).
- **Storefront UI / Brand Kit:** `docs/refactor/` (`mercur-first-handoff.md`, `signature-flow-brand-integration.md`, `typography-v1-report.md`, `warm-ivory-color-system-report.md`, `hero-bong-lua-report.md`).
- **UI & Icon Strict Rules:** `.agents/rules/ui-rules.md` (zero Unicode emoji in UI chrome, strict button/icon primitives).
- **Historical Main Handoff & Operations:** `docs/operations/main-handoff-2026-10-19.md`, `docs/operations/migration-lineages.md`, `docs/operations/local-development.md`, `docs/CoVie-ui-handoff-matrix.md`, `docs/CoVie-ad-engine.md`.
- **Legacy Figma V1 Design Map (37 frozen units, reference for `apps/web`):** [CoVie — V1 UI Design](https://www.figma.com/design/4LcMXFQz3BnU1EXzBk69t2/CoVie-%E2%80%94-V1-UI-Design?node-id=0-1) — `00 Cover` (`0:1`), `01 Foundations` (`3:2`), `02 Components` (`3:3`), `03 Buyer Mobile` (`3:4`), `04 Seller Mobile` (`3:5`), `05 Seller Desktop` (`3:6`), `06 Admin Desktop` (`3:7`), `07 Prototypes` (`3:8`), `99 Archive` (`3:9`). Before modifying legacy Figma-bound routes in `apps/web`, inspect the exact frame `node-id` and verify loading/empty/error/unauthorized desktop & mobile states.

---

## 3. Integrated Product Scope (Verified in `main`)

1. Foundation, Flyway dual-lineage migrations (`V001–V042`), shared error/idempotency/ETag `If-Match` (`"vN"`)/outbox conventions.
2. Identity (email/password Argon2 + Google OAuth onboarding), HttpOnly JWT sessions, distributed SSR token refresh, user profile & PostGIS addresses.
3. Merchants, multi-location coverage (`PRODUCT_DELIVERY`/`SERVICE_AREA`), dynamic category attributes, catalog (Product/Service/Resale), media upload/probe/S3 verification.
4. Carts, shipping policies (`FREE`/`FIXED`/`CONDITIONAL`/`NEGOTIATED`), tracked inventory reservations & concurrency guards, checkout preview/commit with immutable snapshots.
5. Order lifecycle, cancellation/delivery/completion race safety, fulfillment histories, separate direct-payment records (`POL-02`), reviews & reputation projections.
6. Buyer need requests, location-aware merchant candidate matching, responses, and need-sourced checkout.
7. Notifications, outbox dispatching, SSE recipient-isolated invalidation, and scheduled job/Prometheus/Grafana observability.
8. Advertising MVP (Admin/Seller campaigns, ETag review, CTR analytics) & Merchant-funded promotion drafts (`POL-04`).
9. Shared cross-role order complaints & CSKH knowledge base (`POL-03`: Buyer `/orders/[id]` ↔ Seller `/seller/support` ↔ `SUPPORT` `/admin/support`, FAQs on `/policies/returns`, canned replies) + Storefront CMS/SEO live wiring (`SITE_NOTICE`, `HERO_TOP`, `HOME_COLLECTION`, `POLICY_RETURNS_NOTE`, dynamic `generateMetadata()`).
10. Fixed 4-group Admin RBAC (`POL-05`), moderation queue/bulk actions, Seller Billing (`finance-access`), operational reports + CSV (`POL-07`), system settings, audit logs, and CI/Docker/backup/restore/security gates.

---

## 4. Current Delivery Status — Do Not Overstate

| Area | Status | Latest Verified Evidence & Limitations |
| --- | --- | --- |
| **Backend (`apps/api`)** | **Verified locally (`V042`)** | Full Maven regression on final code (`2026-12-17`): **`1,241` tests, `0` failures, `0` errors, `19` opt-in skips, `BUILD SUCCESS`, `EXIT_CODE=0`** (`.local/admin-console-v2/phase-05/backend-regression-final-20261217.log`, using local MinIO image via `-Dcovie.test.minio-image=...`). All 5 Flyway lineages upgrade cleanly to `V042`. |
| **Continuous V3 Unified Web (`apps/web-mercur`)** | **`TECH_PASS` · UI Hardened (`READY_FOR_OWNER_REVIEW`, DEV_ONLY)** | Phases 01–08 + Stabilization + `UI_HARDENING` (`UI-01..UI-12`) verified (`docs/continuous-v3/PROGRESS.md`, `docs/continuous-v3/evidence/ui-hardening/MANIFEST.md`, `238` IDs in `COVERAGE.csv`: `227 VERIFIED`, `1 MOCK_DEV_READONLY [N03]`, `6 OWNER_APPROVED_POLICY_DEFERRED`, `4 TECHNICAL_GAP_NO_BACKEND [S29, S35, BUI-14, BUI-15]`; `75/75` `SOURCE_MAP.csv` git-tree verified): backend `MerchantAnalyticsController` (`MerchantAnalyticsIntegrationTest` 55-order >50 cap PASS, OpenAPI synced), `qa:ui:hardening 8/8` (computed opaque portals, radius, zero raw enums, 360–2560px + zoom 200% + reduced motion), `qa:stabilization:e2e 7/7`, `verify-admin-hardening 7/7`, `qa:admin:e2e 16/16`, `qa:phase05:e2e 19/19`, `verify-seller-core 11/11`, `qa:seller:audit 72/72`, `qa:seller:e2e 6/6`, `qa:buyer:e2e 7/7`, `qa:storefront:e2e 6/6` (`FCP/LCP 492ms`, `CLS 0.0006`), `qa:cross-role:e2e 6/6`, `gitleaks` clean (`0` leaks). Legacy `apps/web` retirement plan documented in `docs/continuous-v3/LEGACY_WEB_RETIREMENT_PLAN.md` (`apps/web` NOT deleted). |
| **Legacy Web (`apps/web`) & Contracts** | **Verified locally** | `pnpm api-client:check`, `web:typecheck`, `web:lint`, `web:build`, targeted Vitest suites pass; `81` Figma cases / `201` captures previously bound in local acceptance ledger. |
| **Git & Security Posture** | **Synced on `main`** | Single active branch `main == origin/main` (`https://github.com/TanBuiDev/covie-marketplace.git`), `0` open PRs, **`0` open CodeQL alerts**, **`0` open Dependabot alerts**, `gitleaks --staged` clean (`0` leaks). |
| **Staging / Production Release** | **NOT COMPLETE / NOT APPROVED** | Staging harness (`staging-p0.spec.ts`), backup/restore verification (`verify-dump.sh`), monitoring configs (`promtool`/`amtool`), and runbooks exist locally, but no live staging/production deployment, real payment, or production acceptance has been executed. |
| **Academic Report (`docs/academic-report/`)** | **Draft archived (2026-09-05)** | `CoVie_BaoCaoDoAn.docx` (113 pages, 52 figures, 40 tables, HUTECH IT metadata for Bùi Lê Hoàng Tấn / `2280602879` / `22DTHH2`). Historical artifact — not live runtime evidence. |

---

## 5. Local Development & Verification Commands

- **Dev stack ports:** API `http://localhost:8081`, Primary Web (`apps/web-mercur`) `http://localhost:3001`, Legacy Web (`apps/web`) `http://localhost:3000`, Postgres/PostGIS `5433` (`covie`), CoVie Redis `6380`, MinIO `9000`.
- **Local secrets:** Keep `.env.local`, `.local/dev/ui-fixture.json`, and disposable dev JWT keys in ignored `infra/secrets/dev/` (generate with `infra/scripts/generate-dev-jwt-keys.sh`).
- **Launcher:** `pnpm dev` / `pnpm dev:stop` (Windows Cloudflared watchdog borrows already-running service and cleans up owned sessions; see `docs/operations/local-development.md`). Run Maven commands sequentially — never overlap two Maven runs sharing `apps/api/target`.

```powershell
# Backend full regression (use cached local MinIO image if quay.io is unreachable)
Set-Location apps/api
.\mvnw.cmd "-Dcovie.test.minio-image=cgr.dev/chainguard/minio@sha256:a05a4497e8dce3cb7a7a1bf1872ba5d30ea988f1e8c22c9e0920503761c4b5f1" test

# OpenAPI & client sync
.\mvnw.cmd -Dtest=OpenApiExportTest -Dcovie.openapi.output=../../packages/api-client/openapi/openapi.json test
pnpm api-client:generate && pnpm api-client:check

# Primary frontend & Admin Console V2 QA (apps/web-mercur)
pnpm --dir apps/web-mercur typecheck
pnpm --dir apps/web-mercur lint
pnpm --dir apps/web-mercur build
pnpm --dir apps/web-mercur qa:admin:audit
pnpm --dir apps/web-mercur qa:admin:e2e
pnpm --dir apps/web-mercur qa:phase05:e2e
pnpm --dir apps/web-mercur qa:seller:audit
pnpm --dir apps/web-mercur qa:seller:e2e
pnpm --dir apps/web-mercur qa:buyer:e2e
pnpm --dir apps/web-mercur qa:storefront:e2e
pnpm --dir apps/web-mercur qa:cross-role:e2e
pnpm --dir apps/web-mercur qa:source-map:audit
pnpm --dir apps/web-mercur qa:stabilization:e2e
pnpm --dir apps/web-mercur qa:ui:hardening

# Legacy frontend (apps/web)
pnpm web:typecheck && pnpm web:lint && pnpm web:test && pnpm web:build
```

---

## 6. Maintenance Checklist & AI Response Convention

- Update `AGENTS.md` (keeping it compact, `< 24 KB`), matching runbooks/plans, and generated OpenAPI/API client whenever behavior, contracts, or verification status change.
- For multi-step engineering handoffs where follow-up work remains open, explicitly state: **Next action**, **Required from you** (`Nothing` if unblocked), and **Completion condition**.
- Historical per-turn checkpoint logs from 2026-09 through 2026-10 remain preserved in Git history (prior to this condensation) and in `docs/operations/main-handoff-2026-10-19.md`.
