# CoVie Design System 2.0 — Comprehensive Acceptance Evidence (Re-Audit)

- **Generated:** 2026-12-16 (Asia/Ho_Chi_Minh)
- **Branch:** `codex/acceptance-receipt-20261021` (pre-existing working tree preserved non-destructively; pre-refactor backup at `E:/WebApp/CoVie-refactor-inputs/_baseline-working-tree-backup/`)
- **Live Local Stack (Active & Verified):**
  - CoVie Web (`Next.js 16.4.6` Turbopack): `http://localhost:3000` (`HTTP 200`)
  - CoVie API (`Spring Boot 4.1.1` / Java 25): `http://localhost:8081` (`/actuator/health = UP`)
  - CoVie Dev PostgreSQL (`compose-postgres-1`): `127.0.0.1:5433/covie` (`healthy`, `covie_demo_recovered` untouched)
  - CoVie Isolated Redis (`compose-redis-1`): `127.0.0.1:6380` (`healthy`, external `orvetrio-redis` on `6379` 100% untouched)
  - CoVie MinIO (`compose-minio-1`): `127.0.0.1:9000-9001` (`healthy`)

---

## 1. Automated Gate Matrix

| Gate | Command / Target | Result | Exact Evidence |
|---|---|---|---|
| Source Lock & 5 Donor Repos | `source-lock.json` + LF-exact `git archive` | **PASS** | 5/5 repos pinned (`01-mercur@fd2167a`, `02-gocart@8366667`, `03-nimara@deddf88`, `04-orbynadmin@6c2796f`, `05-kiranism@80255d8`), 4,602 files, 85/85 preview blob SHAs exact |
| Next.js Security Upgrade | `next@16.4.6` + `eslint-config-next@16.4.6` | **PASS** | Upgraded cleanly from `16.4.1`; `pnpm install --frozen-lockfile` verified inside Docker |
| OpenAPI Sync & Client Regen | `OpenApiExportTest` + `pnpm api-client:generate` + `pnpm api-client:check` | **PASS** | 6/6 OpenAPI contract tests PASS; `packages/api-client/openapi/openapi.json` & `src/generated/schema.ts` regenerated; `tsc --noEmit` exit 0; zero hand-duplicated analytics DTOs |
| Frontend Typecheck | `pnpm web:typecheck` | **PASS** | `tsc --noEmit` exit 0 (0 errors) |
| Frontend ESLint | `pnpm web:lint` | **PASS** | `eslint .` exit 0 (0 errors; baseline had 11 errors) |
| Frontend Full Vitest Suite | `pnpm web:test` | **PASS** | **175 passed | 1 skipped (opt-in Redis), 873/873 passed, 0 failures** (all 6 baseline failures fixed) |
| Frontend Opt-in Redis SSR Refresh | `COVIE_REFRESH_TEST_REDIS_URL=redis://localhost:6380/15 vitest run tests/auth/ssr-refresh-redis.test.ts` | **PASS** | **12/12 passed** on isolated CoVie Redis `6380` (**Total FE: 176/176 files, 885/885 tests PASS, 0 failures, 0 skips**) |
| Frontend Production Build + Docker | `docker build -f apps/web/Dockerfile -t covie-web:ds2-verify .` + container smoke test | **PASS** | Compiled in `13.2s`, TS `24.4s`, 66 App Router routes built, `294MB` distroless nonroot image; container returned **`HTTP 200` (`49,464 bytes`)** |
| Backend Docker Build + Smoke | `docker build -f apps/api/Dockerfile -t covie-api:ds2-verify .` + container smoke test | **PASS** | `BUILD SUCCESS` (Java 25 / Spring Boot 4.1.1), `687MB` Alpine nonroot image; container `/actuator/health = UP` in 23s |
| Backend Analytics + OpenAPI Tests | `AdminAnalyticsServiceTest`, `AdminAnalyticsHttpIntegrationTest`, `OpenApiExportTest` | **PASS** | 11/11 tests PASS on Testcontainers `postgis/postgis:18-3.6` |
| Backend MinIO S3 Tests | `MediaObjectStorageAcceptanceTest`, `S3ObjectStorageTest` with `-Dcovie.test.minio-image=cgr.dev/chainguard/minio@sha256:a05a4497...` | **PASS** | **6/6 passed** (`BUILD SUCCESS` in 35.2s; default `quay.io/minio/minio` returns HTTP 401 from quay.io) |
| Backend Full Regression Suite + V041 Official Migration | `apps/api/mvnw.cmd -f pom.xml clean verify` + MinIO Chainguard + V041 Lineage (`MigrationLineageIntegrationTest`, `PopulatedMigrationUpgradeTest`, `BillingPopulatedMigrationUpgradeTest`) | **PASS** | **1,212 / 1,212 executed tests PASS (0 failures, 0 errors; 19 opt-in skips).** Official `V041__seed_vietnam_standard_categories.sql` verified across fresh, common, billing_partial, billing, and social Flyway lineages (22 categories, 18 attributes, 24 options) without altering any existing rows or checksums. |

---

## 2. Business Journeys (J01–J10) — Live Real-API Verification

Verified via Playwright (`msedge` headless) against live `http://localhost:3000` + `http://localhost:8081` + seeded dev DB `covie` (`.local/dev/ui-fixture.json`, **zero real payOS payments**):

| Journey | Scope | Status | Live Evidence |
|---|---|---|---|
| **J01** | Public Discover -> PDP -> Cart -> Checkout Preview -> Commit Order | **PASS** | `POST /api/v1/me/carts/items` (`201`), fake `FREESHIP_THRESHOLD=150_000` bar removed (`J01_cart_no_fake_freeship: true`); live `POST /api/v1/checkouts/preview` (`200`, `total=85000`) -> `POST /api/v1/checkouts/commit` (`201`, real order `01a27e1d-986e-7494-a4b9-fc46f4957f5f`, `PENDING_CONFIRMATION`) -> `/checkout/success/{id}` rendered `#CV-261216-RA7FM6` |
| **J02** | Seller Catalog Management -> Grid/Table View -> Public PDP Parity | **PASS** | Logged in as `ui.seller@covie.local`; `/seller/{id}/catalog` rendered seeded items with DS 2.0 Grid/DataTable toggle & dark mode parity; public `/items/{productItemId}` matched |
| **J03** | Order Fulfillment State Machine & Cross-Role IDOR Guard | **PASS** | Buyer attempting `POST /api/v1/orders/{id}/confirm` rejected with **`403`**; Buyer reading Seller orders rejected with **`404`**; Seller confirming order via `POST /api/v1/orders/{id}/confirm` returned **`200`** transitioning `PENDING_CONFIRMATION -> CONFIRMED` |
| **J04** | Needs Marketplace (Buyer + Seller) | **PASS** | Buyer `/needs` & Seller `/seller/{id}/needs` loaded live seeded needs (`3` active needs) without errors |
| **J05** | Seller Billing & Admin Billing (Zero Real Payment) | **PASS** | `/seller/{id}/billing` & `/admin/billing` verified read-only/preview safe; zero real payOS transactions executed |
| **J06** | Moderation Queue, Reports & Audit Log | **PASS** | `/admin/reports` displayed 2 live seeded `OPEN` cases (`#20510000`, `#20500000`) with `DisplayId`; `/admin/audit` loaded live audit entries cleanly |
| **J07** | Ads & Real Admin Analytics Overview (Live Charts) | **PASS** | `/seller/{id}/ads`, `/admin/ads` & `/admin` verified live; after live J01/J03 order creation + confirmation, `GET /api/v1/admin/analytics/overview?days=7` returned **`200`** (`Cache-Control: private, no-store`, `ordersCount=1`, `gmvVnd=85000`, `platformBillingRevenueVnd=0`, explicit `null` for `profitVnd`/`trafficVisits`); real Recharts Area + Bar charts verified visually on `w2-28-admin-dashboard-live-charts-dark.png` |
| **J08** | Seller Command Palette & Cache Isolation | **PASS** | `Ctrl+K` opened `CommandPalette` (`J08_seller_command_palette_opens: true`); `clearClientQueryCache()` wired on login, logout, and merchant switch |
| **J09** | Auth, CSRF & Role Boundaries | **PASS** | Missing CSRF on `POST /api/v1/auth/login` rejected with **`403 CSRF_INVALID`**; unauthenticated `/api/v1/admin/analytics/overview` -> **`401`**; Buyer -> **`403`**; Admin -> **`200`** |
| **J10** | Deep-Link, Reload & Theme Persistence | **PASS** | Deep-links to `/items/{id}`, `/merchants/{id}`, `/orders/{id}`, `/admin/orders` resolved cleanly; dark mode (`covie_theme_mode=dark`) persisted across full page reload (`J10_theme_persisted_after_reload: dark`) |

---

## 3. UI Acceptance Matrix (U01–U12) & Visual Eye-Inspection Audit

**65 live screenshots** captured across Wave-1 (40 core screens across Desktop `1440x900`, Tablet `768x1024`, Mobile `390x844` in Light & Dark) + Wave-2 (25 "less-used" screens covering Locations, Delivery, Shipping, Contacts, Minimum Order, Reputation, Notices, Settings, Admin Users/Merchants/Shops/Listings/Categories/Zones/Moderation Detail/Needs/Ads, Buyer Addresses/Notifications/Reputation/Sessions/Needs-New, Checkout Success, and live populated Admin Recharts):

- **Horizontal Overflow (`overflowPx > 0`):** **0 / 65 screens**
- **Uncaught Page Errors:** **0 / 65 screens**
- **Authenticated Console Errors:** **0 / 54 Buyer/Seller/Admin screens**
- **Real Visual Defects Caught by Eye Inspection & Fixed Immediately:**
  1. Legacy `globals.css` `.workspace-shell--admin` + `admin.css` `@import "...clarity-tokens.css"` overrode Dark Mode variables -> remapped `--admin-*` to `--covie-*` and removed `clarity-tokens.css` import.
  2. Legacy `seller-shell.css` hardcoded 17 `--seller-*` light variables & omitted `--seller-text`, and `seller-dashboard-desktop.css` hardcoded a white `linear-gradient` on `.seller-shop-banner` -> remapped all `--seller-*` variables and gradient to `--covie-*`, recaptured & verified 10/10 contrast by eye.
  3. Legacy `order-review-section.module.css` referenced unmapped `--semantic-*` variables -> added `--semantic-*` aliases in `design-tokens.css`.
  4. Legacy `merchant-profile.module.css` `.hero`/`.heroContent`, `profile-overview.module.css` `.sellerBanner`/icon tiles, `marketplace-view.module.css` `.toggleActive`, `admin-category-management-screen.tsx` tree nodes, `quantity-stepper.module.css`, and `admin-catalog-screen.module.css` had light-only gradients/hex -> migrated to DS 2.0 tokens and recaptured/verified by eye.
  5. Hardcoded `FREESHIP_THRESHOLD = 150_000` perk bar in `cart-summary.tsx`, hardcoded delivery ETA in `checkout-preview.tsx`, fake `4.9+` rating in `home-screen.tsx`, fake local wishlist in `catalog-detail.tsx`, fake Admin badges/email & Clarity Ops mock data in `admin-shell.tsx`/`admin-dashboard.tsx` -> **all removed or wired to authoritative backend APIs**.

---

## 4. Performance & Resource Telemetry

Measured on live local stack (`audit-report.json` + `docker stats --no-stream`):

| Screen | Viewport | Theme | Overflow | DCL (ms) | FCP (ms) | `/api/v1/` Reqs | Transfer (KB) |
|---|---|---|---|---:|---:|---:|---:|
| Home (`/`) | 1440x900 | Light | 0px | 418 | 892 | 8 | 143 |
| Home (`/`) | 1440x900 | Dark (warm) | 0px | 102 | 140 | 8 | 141 |
| Search (`/search`) | 1440x900 | Light | 0px | 170 | 224 | 6 | 141 |
| PDP (`/items/{id}`) | 1440x900 | Light | 0px | 378 | 248 | 6 | 143 |
| Buyer Cart (`/cart`) | 1440x900 | Light | 0px | 214 | 320 | 4 | 142 |
| Seller Dashboard | 1440x900 | Light | 0px | 529 | 548 | 0 (SSR) | 141 |
| Seller Catalog | 1440x900 | Light | 0px | 334 | 256 | 0 (SSR) | 141 |
| Admin Dashboard | 1440x900 | Light | 0px | 282 | 288 | 2 | 140 |
| Admin Dashboard | 1440x900 | Dark | 0px | 133 | 172 | 2 | 140 |
| Admin Orders | 1440x900 | Light | 0px | 275 | 316 | 2 | 141 |

**Infrastructure Container Footprint (`docker stats --no-stream`):**
- `compose-postgres-1`: `0.11% CPU` / `155.6 MiB RAM`
- `compose-redis-1` (port `6380`): `0.20% CPU` / `12.56 MiB RAM`
- `compose-minio-1`: `0.03% CPU` / `64.87 MiB RAM`
