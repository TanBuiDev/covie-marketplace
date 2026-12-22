# CoVie Continuous V4 — Authentication & Functional Completion Progress

**Repository:** `E:\WebApp\CoVie` (`main`)
**Baseline:** CoVie Design System V3 Hardened (`4f813710`)
**Last updated:** 2026-12-17

| Phase | Scope | IDs | Status | Evidence |
| --- | --- | --- | --- | --- |
| Phase 01 | SSR Refresh, Redis Coordinator, Remember Me (`V043`), Client Retry & Cross-Tab Logout | AUTH-01, AUTH-02, AUTH-06, AUTH-07, AUTH-10, AUTH-11, AUTH-12 | **TECH_PASS** | `.local/continuous-v4/phase-01/backend-auth-test.log` (53/53 PASS); `.local/continuous-v4/phase-01/phase01-browser-report.json` (9/9 PASS); `typecheck`/`lint`/`build` PASS |
| Phase 02 | Unified Login, `/register` -> `/login`, Google OAuth `rememberMe`/`returnTo` Propagation, Onboarding Status | AUTH-03, AUTH-04, AUTH-05, AUTH-08, AUTH-09, AUTH-10, AUTH-11, AUTH-12 | **TECH_PASS** (`AUTH-08`: `LIVE_GOOGLE_BLOCKED`) | `.local/continuous-v4/phase-02/backend-oauth-test.log` (23/23 PASS); `verify-v4-phase02-login` (6/6 PASS; `googleConfigured=true` with `.env.local`, interactive Google account login not automated) |
| Phase 03 | Buyer Product Favorites (`V044`) | BUI-14 | **TECH_PASS** | `BuyerEngagementIntegrationTest` (2/2 PASS); `verify-v4-phase03-04-engagement` (8/8 PASS); `typecheck`/`lint`/`build` PASS |
| Phase 04 | Buyer Store Follows (`V044`) | BUI-15 | **TECH_PASS** | `BuyerEngagementIntegrationTest` (2/2 PASS); `verify-v4-phase03-04-engagement` (8/8 PASS); `typecheck`/`lint`/`build` PASS |
| Phase 05 | Seller Inventory Movement History | S35 | **TECH_PASS** | `InventoryMovementHistoryIntegrationTest` (1/1 PASS); `verify-v4-phase05-07-seller` (`P05-INVENTORY-MOVEMENTS-UI` PASS) |
| Phase 06 | Seller Bulk Product Import & Bulk Edit | S29 | **TECH_PASS** | `CatalogBulkIntegrationTest` (1/1 PASS); `verify-v4-phase05-07-seller` (Preview Guard + Confirm + Bulk Edit PASS) |
| Phase 07 | Seller Analytics CSV & STAFF Scope Hardening | AN-01, AN-02, AN-03 | **TECH_PASS** | `MerchantAnalyticsIntegrationTest` (2/2 PASS, 10,050 rows streamed); `EXPLAIN` (`0.197ms`/`0.773ms`); `verify-v4-phase05-07-seller` PASS |
| Phase 08 | Full Regression & OpenAPI Client Sync | All | **TECH_PASS** | OpenAPI + TS client PASS; Full Maven regression **1,252/1,252 runnable (`0` fail, `0` err, `19` opt-in skips)**; 12/12 Playwright E2E + 3/3 static audits PASS |
| Phase 09 | Legacy `apps/web` Retirement Readiness (`RETIREMENT_READY_NOT_REMOVED`) | LEGACY-01 | **TECH_PASS** (`NOT_REMOVED`) | `.local/continuous-v4/phase-09/LEGACY_RETIREMENT_READINESS.md` (65 legacy vs 82 unified routes audited; CI/Docker/Playwright deps mapped; `apps/web` preserved) |
| Phase 10 | Release Readiness, Backup/Restore Drill & Security/Perf Audit | REL-01 | **TECH_PASS** (`STAGING_BLOCKED`) | Disposable `pg_dump`/`pg_restore` `V044` drill PASS; `gitleaks` 0 leaks on V4 source/docs/history; `FCP/LCP 612ms, CLS 0.0006`; external staging unavailable |

---

## Phase 01 Verification Summary (`TECH_PASS`)
- **Backend Migration & API (`apps/api`):**
  - Added `apps/api/src/main/resources/db/migration/future/V043__auth_session_persistence.sql` (`auth_sessions.persistent`, `auth_action_tickets.remember_me`, `auth_action_tickets.return_to`).
  - Added `session-refresh-token-ttl: PT24H` (`AuthProperties`), `RememberMe` persistence in `InitialSessionIssuer`, `RefreshRotationTransaction`, `EmailPasswordLoginService`, `SecurityCookieService` (session cookies omit `Max-Age`/`Expires` when `persistent=false`; persistent cookies use `30d`/`15m` bounds when `persistent=true`).
  - Maven Auth Acceptance & Unit Suite: **53/53 PASS, 0 failures, 0 errors, BUILD SUCCESS**.
- **Frontend (`apps/web-mercur` on `http://localhost:3001` with Redis `:6380`):**
  - Ported CoVie Legacy `ssr-refresh`, `refresh-coordinator`, `redis-refresh-store`, `return-to`, and `client-refresh` single-flight + `BroadcastChannel` cross-tab sync.
  - Wired `src/proxy.ts` (`x-covie-pathname`), `admin/layout.tsx`, `seller/layout.tsx`, `/api/session`, `clientApi` (`covie-api.ts`), and `StorefrontContext.tsx`.
  - Chromium E2E (`scripts/qa/verify-v4-phase01-auth.mjs`): **9/9 PASS** (anonymous 0 console errors, SSR redirect on expired/missing `covie_at`, session cookie without `Max-Age`, 4x parallel client refresh single rotation via Redis, cross-tab logout, Seller & Admin SSR recovery, invalid RT cleanup).

## Phase 02 Verification Summary (`TECH_PASS` · `AUTH-08: LIVE_GOOGLE_BLOCKED`)
- **Backend OAuth & Onboarding (`apps/api`):**
  - Added `SafeReturnTo.java` open-redirect sanitizer; updated `GoogleAuthController` (`/start` binds `rememberMe` & `returnTo`), `GoogleAuthService` & `GoogleOAuthSuccessHandler` (propagating `rememberMe` & `returnTo` into sessions and `auth_action_tickets`), `AuthApplicationService.onboardingStatus` + `GET /api/v1/auth/onboarding/status` (read-only non-consuming masked email/expiry/rememberMe/returnTo check).
  - Maven OAuth & Onboarding Suite (`GoogleOAuthPropagationAcceptanceTest`, `AuthAcceptanceTest`, `RememberMeAcceptanceTest`, `AuthOnboardingIntegrationTest`, `AuthOpenApiContractTest`): **23/23 PASS, 0 failures, BUILD SUCCESS** (`.local/continuous-v4/phase-02/backend-oauth-test.log`).
- **Frontend Unified Auth (`apps/web-mercur`):**
  - Unified `/login` (Google primary CTA + shared "Ghi nhớ đăng nhập (30 ngày)" checkbox + Email/Password + `safeReturnTo`), converted `/register` to Server Component redirect preserving `returnTo`/`next`, removed duplicate `/register` link in `UserDropdown`, wired `ActionPasswordForm` read-only `/onboarding/status` probe & `returnTo` redirect.
  - `typecheck`, `lint`, `next build` PASS; Chromium E2E (`scripts/qa/verify-v4-phase02-login.mjs`): **6/6 PASS** (`.local/continuous-v4/phase-02/phase02-browser-report.json`).
  - Honest Blocker (`AUTH-08`): Initial run without `.env.local` Google vars returned `configured: false`; final API start (`http://127.0.0.1:8081` with `.env.local`) reported `googleConfigured=true`, while automated live Google interactive account Consent -> Callback remains unexecuted (`LIVE_GOOGLE_BLOCKED`); stubbed OIDC acceptance tests verify state/ticket propagation (`GoogleOAuthPropagationAcceptanceTest` 2/2 PASS).

## Phases 03–04 Verification Summary (`TECH_PASS` — `BUI-14` & `BUI-15`)
- **Backend Migration & API (`apps/api`, `V044__buyer_favorites_and_store_follows.sql`):**
  - Added `buyer_product_favorites` and `buyer_merchant_follows` tables indexed for paginated lookup and aggregate counts; added `CurrentActorProvider.optionalActor()`, `BuyerEngagementService`, `BuyerFavoritesController` (`/api/v1/me/favorites/items`, `/status`), `BuyerFollowsController` (`/api/v1/me/follows/merchants`), and `PublicMerchantFollowController` (`/api/v1/catalog/merchants/{id}/follow-summary`).
  - Maven Integration (`BuyerEngagementIntegrationTest`): **2/2 PASS, BUILD SUCCESS** (`.local/continuous-v4/phase-03/backend-engagement-test.log`).
- **Frontend Buyer UI (`apps/web-mercur`):**
  - Batched zero-N+1 favorite hydration (`StorefrontContext.ensureFavoriteHydrated` + `removeFavorite`), heart toggles on `EnterpriseProductCard` & `ProductDetailClient`, `MerchantFollowButton` on `/sellers/[id]`, real Buyer pages `/account`, `/account/favorites`, `/account/following`, `/me/favorites`, and `/me/following`.
  - Chromium E2E (`scripts/qa/verify-v4-phase03-04-engagement.mjs`): **8/8 PASS, 0 console/page errors** (`.local/continuous-v4/phase-03/browser-verify.log`).

## Phase 05 Verification Summary (`TECH_PASS` — `S35`)
- **Backend (`apps/api`):** Added `InventoryMovementQueryService` + `GET /api/v1/merchants/{merchantId}/inventory/movements` (`InventoryMovementHistoryPageResponse`, filtering by `locationId`, `locationVariantId`, `movementType`, `from`, `to`, paginated `size <= 100`), strictly enforcing `MANAGE_LOCATION_OFFER` and STAFF assigned-location boundaries (`404` fail-closed on hidden/unassigned locations).
- **Maven Integration (`InventoryMovementHistoryIntegrationTest`):** **1/1 PASS, BUILD SUCCESS** (`.local/continuous-v4/phase-05/backend-inventory-test.log`).
- **Frontend (`apps/web-mercur`):** Added Mercur Vendor `Lịch sử biến động` tab on `/seller/inventory` (`apps/web-mercur/src/app/seller/inventory/page.tsx`) with Vietnamese labels, location & movement type filters, pagination, and STAFF location badge (`verify-v4-phase05-07-seller` PASS).

## Phase 06 Verification Summary (`TECH_PASS` — `S29`)
- **Backend (`apps/api`):** Added `CatalogBulkService` + `MerchantCatalogBulkController` (`/api/v1/merchants/{merchantId}/catalog-items/import/template`, `/import/preview`, `/import/confirm`, `/bulk-edit`): enforces `<= 1 MiB`, `<= 500` rows, UTF-8/BOM CSV parsing, formula-injection blocking (`=`, `+`, `-`, `@`, `\t`, `\r`), zero-DB-mutation dry-run preview, row-isolated `PROPAGATION_REQUIRES_NEW` atomic creation via `CatalogCreateService`, and `<= 100`-item bulk lifecycle/category edit preserving moderation and ownership.
- **Maven Integration (`CatalogBulkIntegrationTest`):** **1/1 PASS, BUILD SUCCESS** (`.local/continuous-v4/phase-06/backend-bulk-test.log`).
- **Frontend (`apps/web-mercur`):** Added CSV Bulk Import modal (template download, file upload/paste, preview table, confirm) and multi-select `<= 100` Bulk Edit toolbar to `apps/web-mercur/src/app/seller/catalog/page.tsx` (`verify-v4-phase05-07-seller` PASS).

## Phase 07 Verification Summary (`TECH_PASS` — `AN-01`, `AN-02`, `AN-03`)
- **Streaming CSV Export (`AN-01`, `AN-03`):** Replaced the silent `10,000`-row cap in `MerchantAnalyticsService` with keyset-paginated `StreamingResponseBody` (`CSV_CHUNK_SIZE = 1,000`, `(o.created_at, o.id) < (?, ?)` descending) in `MerchantAnalyticsController`, emitting transparent `X-Export-Total-Rows`, `X-Export-Returned-Rows`, `X-Export-Has-More`, and `X-Export-Truncated` headers.
- **STAFF Catalog Scope Parity (`AN-02`):** Scoped `querySnapshotCounts` (`activeCatalogItemsCount` and `totalCatalogItemsCount`) via `location_variants` + `variants` when `restrictedLocations` is non-empty for STAFF.
- **Verification:** `MerchantAnalyticsIntegrationTest` **2/2 PASS, BUILD SUCCESS** including 10,050-row streaming CSV export (`10,051` lines) & STAFF catalog isolation (`.local/continuous-v4/phase-07/backend-analytics-test.log`); Postgres `EXPLAIN (ANALYZE, BUFFERS)` verified (`0.197 ms` keyset CSV query, `0.773 ms` STAFF catalog count query, `.local/continuous-v4/phase-07/analytics-explain.txt`). Updated `apps/web-mercur/src/app/seller/analytics/page.tsx` to display exported row count toast & STAFF branch badge.

## Phase 08 Verification Summary (`TECH_PASS` — OpenAPI Sync & Full Regression)
- **OpenAPI & TS Client:** `AuthOpenApiContractTest` + `OpenApiExportTest` **7/7 PASS** (`.local/continuous-v4/phase-08/openapi-export.log`); `pnpm api-client:generate && pnpm api-client:check` **PASS** (`.local/continuous-v4/phase-08/api-client-sync.log`).
- **Full Backend Regression (`apps/api`):** Updated `MigrationLineageIntegrationTest` & `PopulatedMigrationUpgradeTest` expectations from `042`/`29` to `044`/`31` and added a 3-attempt deadlock retry in `AuthAcceptanceSupport.clearDatabase()`. Full Maven suite: **`1,252` tests run, `0` failures, `0` errors, `19` opt-in skips, `BUILD SUCCESS`** (`.local/continuous-v4/phase-08/backend-regression.log`). Plus ported opt-in multi-process SSR browser suite `WebMercurSsrRefreshBrowserIntegrationTest` (`-Dcovie.test.ssr-browser=true`): **2/2 PASS, BUILD SUCCESS** (`.local/continuous-v4/phase-08/webmercur-ssr-browser-test.log`).
- **Frontend Build & Audits (`apps/web-mercur`):** `typecheck` (0 errors), `eslint` (0 errors, 1 pre-existing warning in `data-table.tsx`), `next build` (69 static/dynamic route entries; `.next` = 295.8 MB), `qa:admin:audit` (110/110 IDs, 24/24 admin routes), `qa:seller:audit` (72/72 V3 rows), `qa:source-map:audit` (75/75 rows) all **PASS**.
- **Live Browser E2E Suites (12/12 PASS, 0 failures):**
  - `verify-v4-phase01-auth.mjs`: **9/9 PASS**
  - `verify-v4-phase02-login.mjs`: **6/6 PASS** (`googleConfigured=true`)
  - `verify-v4-phase03-04-engagement.mjs`: **8/8 PASS**
  - `verify-v4-phase05-07-seller.mjs`: **6/6 PASS**
  - `qa:ui:hardening`: **8/8 PASS** | `qa:stabilization:e2e`: **7/7 PASS** | `qa:admin:e2e`: **16/16 PASS** | `qa:phase05:e2e`: **19/19 PASS** | `qa:seller:e2e`: **6/6 PASS** | `qa:buyer:e2e`: **7/7 PASS** | `qa:storefront:e2e`: **6/6 PASS** | `qa:cross-role:e2e`: **6/6 PASS**.

## Phase 09 Verification Summary (`RETIREMENT_READY_NOT_REMOVED`)
- Documented full 65-route (`apps/web`) vs 82-route (`apps/web-mercur`) parity, CI/Docker/Playwright/script dependencies, cutover checklist, and rollback plan in `.local/continuous-v4/phase-09/LEGACY_RETIREMENT_READINESS.md` (keeping strictly the 3 ledger files inside `docs/continuous-v4/`). Legacy `apps/web` remains **100% intact**.

## Phase 10 Verification Summary (`TECH_PASS` · `STAGING_BLOCKED`)
- **Backup / Restore Drill:** Executed `pg_dump` -> `createdb` -> `pg_restore` -> `flyway_schema_history` (`044`) + `buyer_product_favorites`/`buyer_merchant_follows`/`auth_sessions.persistent` check -> `dropdb` (`DRILL_OK=covie_v4_drill_20261217202504`, `.local/continuous-v4/phase-10/pg-backup-restore-drill.log`).
- **Secret Scan (`gitleaks`):** `0` leaks in `apps/api/src`, `apps/web-mercur/src`, `docs/continuous-v4`, `.local/continuous-v4`, and `1,044` git commits (`7` pre-existing `generic-api-key` warnings in historical `docs/` planning docs flagged for awareness).
- **Performance:** `qa:storefront:e2e` measured `navMs=1452, fcp=612ms, lcp=612ms, cls=0.0006, overflow=0px`.
- **Honest Blockers:** External staging deployment (`STAGING_BLOCKED`, local environment only) and automated live interactive Google account sign-in (`AUTH-08: LIVE_GOOGLE_BLOCKED`). Repository changes remain uncommitted/unpushed pending Owner review.
