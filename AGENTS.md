# CoVie Project Context (`AGENTS.md`)

**Last updated:** 2026-12-22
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
| **Primary Buyer / Seller / Admin Web (`apps/web-mercur`)** | Next.js 16.4.5, React 19, TypeScript, Tailwind CSS (`http://localhost:3001`) — Mercur Storefront (`Signature Flow`, Warm Ivory, `Fraunces` + `Plus Jakarta Sans`) + **Buyer Center** (`BuyerAccountShell`) + **Mercur Vendor Seller Center** (`[data-mercur-seller]` scoped, 25 routes) + **OrbynAdmin Core** (`[data-orbyn-admin]` scoped, 24 routes). |
| **Legacy Reference Web (`apps/web`)** | Next.js 16.4.6, React 19, TypeScript (`http://localhost:3000`), Vitest + Playwright harness, frozen Figma V1 baseline. |
| **Backend API (`apps/api`)** | Spring Boot 4.1.1, Java 25, Maven (`http://localhost:8081` locally; port `8080` occupied by host service). |
| **Database & Storage** | PostgreSQL 18 + PostGIS (`localhost:5433/covie`, Flyway `V050`), Redis (`localhost:6380` for CoVie; `6379` reserved by Orvetrio), MinIO S3-compatible storage (`localhost:9000`). |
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

1. Foundation, Flyway dual-lineage migrations (`V001–V050`), shared error/idempotency/ETag `If-Match` (`"vN"`)/outbox conventions.
2. Identity (email/password Argon2 + Google OAuth onboarding), HttpOnly JWT sessions, distributed SSR token refresh, user profile & PostGIS addresses.
3. Merchants, multi-location coverage (`PRODUCT_DELIVERY`/`SERVICE_AREA`), dynamic category attributes, catalog (Product/Service/Resale), media upload/probe/S3 verification. Illustrative catalog photos remain labeled with accessible creator/source/license attribution; technical conversion records stay in the audited provenance manifest, not the default sales copy.
4. Carts, shipping policies (`FREE`/`FIXED`/`CONDITIONAL`/`NEGOTIATED`), tracked inventory reservations & concurrency guards, checkout preview/commit with immutable snapshots. Confirmed checkout receipts latch before draft retirement/cart refresh; a bounded handoff and buyer-scoped recovery handle prevent transient false cart warnings and duplicate submissions. Receipt details still verify against the order API. A buyer-facing seller-delivery capability requires the declared branch capability, an active product coverage and active shipping policy; quote/commit still revalidate them. Buyer address editor is shared by address book and checkout; map/GPS/typed address require pin review, owner scope and versioned edits. Optional lookup is fail-closed pending explicit privacy approval and server-only provider credentials; see [buyer address geocoding](docs/runbooks/buyer-address-geocoding.md).
5. Order lifecycle, cancellation/delivery/completion race safety, fulfillment histories, separate direct-payment records (`POL-02`), reviews & reputation projections.
6. Buyer need requests, location-aware merchant candidate matching, responses, and need-sourced checkout.
7. Notifications, outbox dispatching, SSE recipient-isolated invalidation, and scheduled job/Prometheus/Grafana observability.
8. Advertising MVP (Admin/Seller campaigns, ETag review, CTR analytics) & Merchant-funded promotion drafts (`POL-04`).
9. Shared cross-role order complaints & CSKH knowledge base (`POL-03`: Buyer `/orders/[id]` ↔ Seller `/seller/support` ↔ `SUPPORT` `/admin/support`, FAQs on `/policies/returns`, canned replies) + Storefront CMS/SEO live wiring (`SITE_NOTICE`, `HERO_TOP`, `HOME_COLLECTION`, `POLICY_RETURNS_NOTE`, dynamic `generateMetadata()`).
10. Fixed 4-group Admin RBAC (`POL-05`), moderation queue/bulk actions, Seller Billing (`finance-access`), operational reports + CSV (`POL-07`), system settings, audit logs, and CI/Docker/backup/restore/security gates.

---

## 4. Current Delivery Status — Do Not Overstate

**Altare demo only** — https://covie.tanbui.io.vn uses Cloudflare proxy and hostname-specific origin port 26893 with strict TLS. Demo profile, separate synthetic data and V050. Verified Buyer product detail, Seller and Admin login over HTTPS. Google OAuth shares the dev client by owner request. Owner confirmed Google sign-in. Cloudflare sending DNS ready for mail.covie.tanbui.io.vn, no test mail sent. Real Altare restart verified, 6/6 services automatic. Windows watch removed by owner. Server-side demo-monitor every 60s. Monitor disk before releases, MinIO may reject writes even when live. Job failure email deployed but disabled. GitHub main synced through V050. CI gates public demo prereleases. Altare demo-update checks main every 5 minutes without workstation credentials. Isolated rollback drill passed. Check active-demo and live CI for deployed SHA. Use pnpm demo:status or pnpm demo:start for recovery. No offsite copy, production or staging sign-off. See docs/operations/phase-10.md.

**Seller online-payment lock**: The global `billing.payment_locked` setting defaults to locked; it supplements (never replaces) both deployment-level payOS/release gates. Scope is new seller subscription payments only; buyer COD/direct bank transfer, existing invoice settlement and reads are independent. See [the operator runbook](docs/runbooks/seller-billing-payment-lock.md).

**Seller billing and OxMail** � Owner-only quotes, invoices and renewal controls in Mercur. Payment enabled only by server capability. PayOS money and reconciliation OFF. Transactional OxMail adapter disabled pending mailbox provisioning and owner approval. SMTP mocked only. No production approval.

**Phase 10 operations (local preparation)** — CI and Release use the independent Mercur lockfile and standalone Docker image. Root web:* commands now target Mercur on 3001. See [the release guide](docs/operations/phase-10.md). Verified local launcher, image and static assets, Google sign-in entry, SMTP loopback, ingress and rollback fixtures, monitoring rules, isolated V050 restore across nine tables. Google callback confirmed on demo only. No remote SMTP delivery, offsite copy, live staging, production approval or deploy.

**Phase 09 promotions (DEV_ONLY, V050)** — POL-04 stays draft-only by default. Explicit COVIE_GROWTH_SANDBOX=true on local/test only (excluded on staging/prod) enables /seller/promotions launch, stop and completed-order reports, /deals and single-deal checkout. Merchant-only funding, zero platform spend. See docs/operations/local-development.md for rules. Focused backend 39/39 including six deal types, migrations and OpenAPI. Client check, web build and scoped lint passed. Chrome verified seller draft and launch, guest discovery, 390px buyer preview (85,000 to 76,500 VND), stop and removal from feed. No browser order commit, full regression or release approval.

**Phase 08 Social Commerce** — locked by owner, not implemented. Keep flags off.

**Phase 07 notifications and PWA (DEV_ONLY, V049)** — /install, /me/notifications, /seller/notices. Service worker caches only static offline page and icon. Session-bound opt-in Web Push via VAPID with account preferences for new orders, chat, quotes, order status and appointments. Local key provisioned by scripts/prepare-dev-push.mjs. Never log endpoints or keys. Inbox remains available independently of Push. Focused backend 41/41, web build, scoped lint and API client check. Fresh desktop Chrome profile passed installability, real subscription → test send → one native notification → unsubscribe. Offline fallback, preference save/restore, mobile-width layouts verified. No physical phone install, full regression or production deployment.

**Phase 06 storefront (DEV_ONLY, V048)** — Seller /seller/settings edits logo, banner, theme, featured items and collections. /seller/locations/[locationId]?tab=hours supports SHOP shifts without enabling appointments. /sellers/[id] shows visible items, branch opening hours, review pagination, 30-day chat response metrics, link sharing and downloadable QR. Focused backend 23/23 including migration lineages, catalog visibility, stale edits and OpenAPI. Chrome exercised dev uploads, settings save, separate public read and restoration on the UI fixture. No full regression or production deployment.

**Phase 05 service appointments (DEV_ONLY, V047)** — /seller/calendar (25 Seller pages) manages weekly SHOP shifts, branch capacity, day/week agenda and staff. Service product → checkout → order appointment. Order state controls confirmation and cancellation. Confirmed changes require mutual consent. In-app reminders inside 60 minutes. Branches without rules still accept unscheduled requests. Focused backend 18/18 including concurrent final-slot commits, OpenAPI and migrations. Client check, web build and scoped ESLint passed. Chrome exercised live reads and simulated slot selection/rules save. No complete browser booking or full regression for this change.

**Phase 04 nearby search (DEV_ONLY)** — /nearby and the storefront header use GET /api/v1/catalog/nearby (PostGIS, unaccent, pg_trgm). Leaflet with OpenStreetMap tiles, browser GPS, manual pin, saved addresses, branch hours and delivery coverage, account-scoped local history. Defaults to 20 km and up to 24 results per group. Area-only coverage requires a saved address. Local Chrome verified simulated GPS, address selection, cluster expansion, branch selection, mobile and desktop search. Focused integration and OpenAPI tests, generated client check, scoped lint and web build passed. No full regression or live rollout.

**Phase 03 buyer shopping (DEV_ONLY, V046)** — Home resumes cart and 24 recent IDs per browser/profile. Product suggestions use category, shop and repeated completed-order pairs. /account/feed lists new items from followed shops. Favorites watch the minimum listed price and available stock across branches every 30s. Order detail supports progress and repeat purchases. Browser checks verified recent views, recommendations, followed feed, mobile layout, and original offer/quantity cart round trip. Focused Flyway, engagement and OpenAPI tests passed, generated client check, scoped lint and web build passed. No full regression or live release.

**Seller catalog and contacts (DEV_ONLY)** — /seller/settings manages phone, Zalo and Messenger. Catalog forms support category attributes, tags, multi-variant creation, variant edits, branch prices and image galleries. CatalogImageController checks item visibility or merchant access before reading READY catalog images from private storage. Local Chrome verified contact CRUD, two images and variants, price/SKU changes, 390 px gallery and public image 404/200/404 across draft, publish and archive. OpenAPI export 6/6, generated client check, web build and scoped lint passed. No full regression for this increment.

**V5 Chat Phase 02 (local)** — Buyer `/messages`, Seller `/seller/messages` (24 Seller page files), report review in `/admin/moderation`. V045 stores private messages, bounded re-encoded JPEGs and moderation decisions. Fee and service-time proposals are conversation records only. Focused backend checks 14/14 including migration lineages and OpenAPI. Local browser exercised messaging, product/image sharing, agreements, blocking and report dismissal. Previous V4 totals below are historical.

**V5 Seller Phase 01 (local)** — `/seller` uses `GET /api/v1/merchants/{merchantId}/work-items` for six queues and existing command endpoints. SSE invalidations plus 15-second foreground refresh. Local checks covered live reads, 390/1366px layout and a simulated confirmation response. Full V4 regression figures below predate this change.

| Area | Status | Latest Verified Evidence & Limitations |
| --- | --- | --- |
| **Backend (`apps/api`)** | **Verified locally (`V044`)** | Full Maven regression on final V4 code (`2026-12-17`): **`1,252` tests, `0` failures, `0` errors, `19` opt-in skips, `BUILD SUCCESS`, `EXIT_CODE=0`** (`.local/continuous-v4/phase-08/backend-regression.log`, using local MinIO image via `-Dcovie.test.minio-image=...`), plus opt-in `WebMercurSsrRefreshBrowserIntegrationTest` **`2/2 PASS`** (`-Dcovie.test.ssr-browser=true`). All 5 Flyway lineages upgrade cleanly to `V044` (`V043` Remember Me persistence, `V044` Buyer favorites & store follows). |
| **Continuous V4 Unified Web (`apps/web-mercur`)** | **`TECH_PASS` · V4 Phases 01–10 (`DEV_ONLY`; `AUTH-08: LIVE_GOOGLE_BLOCKED`, `REL-01: STAGING_BLOCKED`)** | V4 + V3 verified (`docs/continuous-v4/{PROGRESS.md,COVERAGE.csv,SOURCE_MAP.csv}`, `.local/continuous-v4/phase-09/LEGACY_RETIREMENT_READINESS.md`): ported Legacy SSR Refresh + AES-256-GCM Redis coordinator (`:6380`) + Remember Me + unified `/login` + Buyer Favorites/Follows (`BUI-14`, `BUI-15`) + Inventory Movement History (`S35`) + Catalog CSV Bulk Import/Edit (`S29`) + Streaming keyset Analytics CSV (`>10k` rows, `X-Export-*`, `AN-01..03`). **`12/12` Playwright suites PASS** (`v4-phase01-auth 9/9`, `v4-phase02-login 6/6`, `v4-phase03-04-engagement 8/8`, `v4-phase05-07-seller 6/6`, `qa:ui:hardening 8/8`, `qa:stabilization:e2e 7/7`, `qa:admin:e2e 16/16`, `qa:phase05:e2e 19/19`, `qa:seller:e2e 6/6`, `qa:buyer:e2e 7/7`, `qa:storefront:e2e 6/6` [`FCP/LCP 612ms`, `CLS 0.0006`], `qa:cross-role:e2e 6/6`), plus `qa:admin:audit` (110/110), `qa:seller:audit` (72/72), `qa:source-map:audit` (75/75), `pnpm api-client:check`, disposable-DB `pg_dump`/`pg_restore` `V044` drill PASS, `gitleaks` 0 leaks on V4 source/docs/history. Legacy `apps/web` marked `RETIREMENT_READY_NOT_REMOVED` (**NOT deleted**). |
| **Legacy Web (`apps/web`) & Contracts** | **Verified locally** | `pnpm api-client:check`, `legacy:typecheck`, `legacy:lint`, `legacy:build`, targeted Vitest suites pass; `81` Figma cases / `201` captures previously bound in local acceptance ledger. |
| **Git & Security Posture** | **Historical V4 snapshot** | Single active branch `main == origin/main` (`https://github.com/TanBuiDev/covie-marketplace.git`), `0` open PRs, **`0` open CodeQL alerts**, **`0` open Dependabot alerts**, `gitleaks --staged` clean (`0` leaks). |
| **Staging / Production Release** | **NOT COMPLETE / NOT APPROVED** | Staging harness (`staging-p0.spec.ts`), backup/restore verification (`verify-dump.sh`), monitoring configs (`promtool`/`amtool`), and runbooks exist locally, but no live staging/production deployment, real payment, or production acceptance has been executed. |
| **Academic Report (`docs/academic-report/`)** | **Draft archived (2026-09-05)** | `CoVie_BaoCaoDoAn.docx` (113 pages, 52 figures, 40 tables, HUTECH IT metadata for Bùi Lê Hoàng Tấn / `2280602879` / `22DTHH2`). Historical artifact — not live runtime evidence. |

---

## 5. Local Development & Verification Commands

- **Dev stack ports:** API `http://localhost:8081`, Primary Web (`apps/web-mercur`) `http://localhost:3001`, Legacy Web (`apps/web`) `http://localhost:3000`, Postgres/PostGIS `5433` (`covie`), CoVie Redis `6380`, MinIO `9000`.
- **Local secrets:** Keep `.env.local`, `.local/dev/ui-fixture.json`, and disposable dev JWT keys in ignored `infra/secrets/dev/` (generate with `infra/scripts/generate-dev-jwt-keys.sh`).
- **Setup:** Node 24, pnpm 11.27.1, `pnpm install --frozen-lockfile` then `pnpm web:install`. **Launcher:** `pnpm dev` / `pnpm dev:stop` (Windows Cloudflared watchdog borrows already-running service and cleans up owned sessions; see `docs/operations/local-development.md`). Run Maven commands sequentially — never overlap two Maven runs sharing `apps/api/target`.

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
pnpm legacy:typecheck && pnpm legacy:lint && pnpm legacy:test && pnpm legacy:build
```

---

## 6. Maintenance Checklist & AI Response Convention

- Update `AGENTS.md` (keeping it compact, `< 24 KB`), matching runbooks/plans, and generated OpenAPI/API client whenever behavior, contracts, or verification status change.
- For multi-step engineering handoffs where follow-up work remains open, explicitly state: **Next action**, **Required from you** (`Nothing` if unblocked), and **Completion condition**.
- Historical per-turn checkpoint logs from 2026-09 through 2026-10 remain preserved in Git history (prior to this condensation) and in `docs/operations/main-handoff-2026-10-19.md`.
