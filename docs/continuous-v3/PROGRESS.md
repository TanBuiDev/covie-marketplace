# CoVie Continuous Implementation V3 — Master Progress Ledger

> Single Source of Truth for `CoVie_Continuous_Implementation_V3` Phases 01–08 (Development / Isolated Staging Only).
> - **Baseline HEAD at start:** `9d5351422933ce8b1a815f65726a5770dd8d6caf` (`main == origin/main`, 2026-12-17).
> - **Pinned Upstream Source Repositories (Verified on Local Disk `E:\WebApp\CoVie-refactor-upstreams\`):**
>   - `01-mercur`: `fd2167a1a731ec1aadbbb39d68b760add6eda004` (MIT, Copyright 2025 Rigby) — Seller UI Core (`packages/vendor`) & Storefront Visual Authority
>   - `02-gocart`: `8366667a730c700a63b020f3e8c493cac449bbe1` (MIT, Copyright 2025 GreatStackDev) — Reference
>   - `03-nimara`: `deddf882baa4556959773aeb8f370e1c590d5d79` (BSD-3-Clause, Copyright 2024 Mirumee Labs) — Reference
>   - `04-orbynadmin`: `6c2796f7baf7330ca9f4e8260a92af59cb97070d` (MIT, Copyright 2026 OrbynAdmin) — Admin UI Core
>   - `05-kiranism`: `80255d8ef9dc2120ebfb5ab652342de257a4e979` (MIT, Copyright 2023 Kiranism) — Reference
> - **Hard Safety Gates Preserved:** All gated feature flags OFF; zero writes to `covie_demo_recovered`; zero real payments/payouts; zero production deployment; Orvetrio Redis `:6379` untouched; reserved Owner order `UI-ORD-P05-OWNER` untouched.
> - **Companion Ledgers:** [SOURCE_MAP.csv](file:///e:/WebApp/CoVie/docs/continuous-v3/SOURCE_MAP.csv) · [COVERAGE.csv](file:///e:/WebApp/CoVie/docs/continuous-v3/COVERAGE.csv)

---

## Phase Summary Matrix

| Phase | Spec | Status | Approval Posture | Updated At | Next Task |
|---|---|---|---|---|---|
| **01 — Admin Hardening** | `01_ADMIN_HARDENING.md` | **TECH_PASS** | Dev Verified (not prod) | 2026-12-17 | Phase 02 (`SC-01..`) |
| **02 — Seller Core (Mercur Vendor)** | `02_SELLER_CORE.md` | **TECH_PASS** | Dev Verified (not prod) | 2026-12-17 | Phase 03 (`S01..S72`) |
| **03 — Seller Screens** | `03_SELLER_SCREENS.md` | **TECH_PASS** | Dev Verified (not prod) | 2026-12-17 | Phase 04 (`SBE-01..07`) |
| **04 — Seller Integration** | `04_SELLER_INTEGRATION.md` | **TECH_PASS** | Dev Verified (not prod) | 2026-12-17 | Phase 05 (Buyer Center) |
| **05 — Buyer Center** | `05_BUYER_CENTER.md` | **TECH_PASS** | Dev Verified (not prod) | 2026-12-17 | Phase 06 (`SF-01..SF-20`) |
| **06 — Storefront** | `06_STOREFRONT.md` | **TECH_PASS** | Dev Verified (not prod) | 2026-12-17 | Phase 07 (`X01..X16`) |
| **07 — Cross-Role QA** | `07_CROSS_ROLE_QA.md` | **TECH_PASS** | Dev Verified (not prod) | 2026-12-17 | Phase 08 (`REL-01..REL-10`) |
| **08 — Release Readiness** | `08_RELEASE_READINESS.md` | **TECH_PASS** | **`READY_FOR_OWNER_REVIEW`** (`PRODUCTION_NOT_DEPLOYED`) | 2026-12-17 | Owner review & authorization |

---

## Phase 01 — Admin Hardening (`AD-01..AD-10`) — **TECH_PASS**

### Task Breakdown & Evidence

| Task ID | Status | Changes / Findings | Verification & Evidence |
|---|---|---|---|
| **AD-01** | **PASS** | Verified all 5 upstream repos & root licenses (`MIT` for OrbynAdmin/Mercur/GoCart/Kiranism, `BSD-3-Clause` for Nimara); updated `docs/admin-console-v2/THIRD_PARTY_NOTICES.md`; generated 45-row provenance mapping of every `admin-core/` file + key routes against `04-orbynadmin@6c2796f7`. | `docs/continuous-v3/SOURCE_MAP.csv` (45 Phase 01 rows verified against `git ls-tree`). |
| **AD-02** | **PASS** | Compared fresh CoVie Admin captures (1366 light/dark, 1920, 390 light/dark, orders, settings) directly against OrbynAdmin baseline `.local/admin-console-v2/phase-01/orbyn-baseline/`. Shell, KPI cards, charts, DataTable, spacing, and dark tokens align with valid CoVie branding/Vietnamese data differences only. | `.local/continuous-v3/phase-01/visual/covie-admin-*.png` (7 screenshots). |
| **AD-03** | **PASS** | Split Next.js App Router root layout: moved Storefront/Buyer/Auth routes into `src/app/(storefront)/` with dedicated `StorefrontShellServer` + `generateMetadata()`, removed `AppChromeGate.tsx`, and stripped Storefront fetches/providers from `src/app/layout.tsx`. Admin routes now fire **0** Storefront API requests (SSR & client) and render **0** `#covie-app-shell` DOM nodes. | `verify-admin-hardening.mjs` (`AD-03 PASS`), `perf-after.json` (`/admin` client API calls dropped from 5 → 1). |
| **AD-04** | **PASS** | Decoupled Admin theme into `covie_admin_theme` + `html[data-orbyn-admin-theme]` in `layout.tsx`, `orbyn-admin.css`, `orbyn-admin-shell.tsx`, and `StorefrontContext.tsx`. Switching Admin Dark/Light preserves Storefront `covie_theme` across reloads, Radix portals (`[data-orbyn-admin-portal]`), and SPA navigation. | `verify-admin-hardening.mjs` (`AD-04 PASS`). |
| **AD-05** | **PASS** | Confirmed zero imports and removed dead mock/demo files (`marketplace-demo-store.tsx`, `cartMock.ts`, `sellerMock.ts`, `singleProductMock.ts`, `sort-productsMock.ts`). Hardened `/admin/system-health` to report truthful live probe status, zero mock fallback, and explicit `N03 · MOCK_DEV · Read-only` masked SMTP card (`••••`). | `verify-admin-hardening.mjs` (`AD-05 PASS`), `pnpm --dir apps/web-mercur build` exit `0`. |
| **AD-06** | **PASS** | Confirmed runtime authority: `apps/web-mercur` (`:3001`, 24 Admin routes) is active runtime; legacy `apps/web` (`:3000`, 17 Admin routes) preserved intact as functional baseline for Seller/Buyer parity (Phases 02–05) without deleting legacy features. | Preflight route inventory (`apps/web/app/(admin)` = 17 routes, `apps/web-mercur/src/app/admin` = 24 routes). |
| **AD-07** | **PASS** | Audited `MigrationLineageConfiguration.java` and `db/migration/future/V041..V042`. Ran `MigrationLineageIntegrationTest`, `BillingPopulatedMigrationUpgradeTest`, and `SocialPopulatedMigrationUpgradeTest`: all 5 lineages (`fresh`, `common`, `billing_partial`, `billing`, `social`) migrate cleanly to `V042`, validate `V001–V040` checksums, and reject corrupted/unknown histories without altering rows. | `.local/continuous-v3/phase-01/backend-phase01-verify.log` (`14` tests, `0` failures, `0` errors, `0` skipped, `EXIT_CODE=0`). |
| **AD-08** | **PASS** | Reconciled all 110 Admin IDs into `docs/continuous-v3/COVERAGE.csv` (`33` write verified, `70` read verified, `1` `MOCK_DEV [N03]`, `6` `DEFERRED_POLICY`), backed by `AdminPhase05IntegrationTest`, `AdminDeferredNineWritesIntegrationTest`, `qa:admin:e2e`, and `qa:phase05:e2e`. Audited the 19 opt-in skipped tests in full backend log: 18 are opt-in browser/EXPLAIN/video-probe/CORS harness tests and 1 is a Billing release-flag opt-in test (none are regressions). | `qa:admin:audit` (`110/110`, `0` secrets), `backend-phase01-verify.log`, `docs/continuous-v3/COVERAGE.csv`. |
| **AD-09** | **PASS** | Removed insecure global `ADMIN` fallback in `src/app/admin/layout.tsx`: errors on `/api/v1/admin/access/me` now fail closed with explicit retry UI (`admin-access-fail-closed`). Added `allowedGroups` + `filterAdminNavGroups()` + `canAccessAdminPath()` in `nav-config.ts`, `admin-sidebar.tsx`, `admin-header.tsx`, and `orbyn-admin-shell.tsx` aligned with backend `AdminAccessPolicy`. Verified `SUPPORT`-only hides Finance/Moderation/Access/CMS/Settings links, blocks deep links with 403 UI + 0 unauthorized fetches, and receives HTTP `403` from backend APIs. | `verify-admin-hardening.mjs` (`AD-09` 3/3 PASS), `qa:admin:e2e` (`SuiteD PASS`), `qa:phase05:e2e` (`CrossRole3Session PASS`). |
| **AD-10** | **PASS** | Measured BEFORE vs AFTER median metrics across `/admin`, `/admin/orders`, `/admin/support`, `/admin/users` (3 runs each, same machine/fixture) and removed duplicate `/admin/analytics/overview` fetch on `/admin`. Every route improved **19%–29%** in navigation time, **18%–45%** in FCP/LCP, **~51 KB** smaller JS bundle, `CLS <= 0.0076`, and zero Hero/Storefront asset references. | `.local/continuous-v3/phase-01/perf-before.json` vs `perf-after.json`. |

### Phase 01 Performance Before vs After (Median of 3 Runs, 1366×768)

| Route | Nav ms (Before → After) | FCP/LCP ms (Before → After) | JS Bytes (Before → After) | Max CLS | Client API Calls (Before → After) |
|---|---:|---:|---:|---:|---:|
| `/admin` | `1465` → **`1047`** (-28.5%) | `292` → **`160`** (-45.2%) | `1,298,347` → **`1,246,705`** | `0.0076` | `5` → **`1`** |
| `/admin/orders` | `1234` → **`940`** (-23.8%) | `232` → **`148`** (-36.2%) | `911,185` → **`859,707`** | `0` | `5` → **`2`** |
| `/admin/support` | `1221` → **`963`** (-21.1%) | `248` → **`204`** (-17.7%) | `864,563` → **`813,085`** | `0.006` | `7` → **`4`** |
| `/admin/users` | `1153` → **`933`** (-19.1%) | `200` → **`148`** (-26.0%) | `908,862` → **`857,384`** | `0` | `6` → **`3`** |

### Phase 01 Verification Commands & Exit Codes

| Command | Exit Code | Result |
|---|---:|---|
| `pnpm --dir apps/web-mercur build && pnpm --dir apps/web-mercur typecheck && pnpm --dir apps/web-mercur lint` | `0` | 50/50 routes built, 0 TS errors, 0 ESLint errors |
| `node apps/web-mercur/scripts/qa/measure-admin-perf.mjs --label=before` / `--label=after` | `0` | All 4 Admin routes improved; 0 Storefront/Hero leaks |
| `node apps/web-mercur/scripts/qa/verify-admin-hardening.mjs` | `0` | `7/7 PASS` |
| `pnpm --dir apps/web-mercur qa:admin:audit` | `0` | `110/110` IDs reconciled, `24/24` Admin routes, `0` secrets |
| `pnpm --dir apps/web-mercur qa:admin:e2e` | `0` | `16/16 PASS` (24/24 routes + 4-persona RBAC + Storefront/Seller regression) |
| `pnpm --dir apps/web-mercur qa:phase05:e2e` | `0` | `19/19 PASS` (3-session `SUPPORT`-only + live public CMS/SEO verified & restored) |
| `apps/api/mvnw.cmd -Dtest="MigrationLineageIntegrationTest,BillingPopulatedMigrationUpgradeTest,SocialPopulatedMigrationUpgradeTest,AdminPhase05IntegrationTest,AdminDeferredNineWritesIntegrationTest" test` | `0` | `14` tests, `0` failures, `0` errors, `0` skipped (`BUILD SUCCESS`) |

---

## Phase 02 — Seller Center: Mercur Vendor Core (`SC-01..`) — **TECH_PASS**

### Key Ported Architecture (Real Mercur `packages/vendor@fd2167a1a731ec1aadbbb39d68b760add6eda004`)
- **Scoped Mercur Vendor Design System (`apps/web-mercur/src/app/seller/mercur-seller.css`):** Exact `@medusajs/ui-preset@2.23.2` light & dark CSS custom properties (`--ms-bg-base`, `--ms-bg-subtle`, `--ms-fg-*`, `--ms-elevation-card-rest`, `--ms-elevation-modal`, `--ms-ease-sidebar: cubic-bezier(0.2, 0, 0, 1)`) scoped strictly to `[data-mercur-seller]` / `[data-mercur-seller-portal]` with isolated `covie_seller_theme` preference (`html[data-mercur-seller-theme="dark"]`). Zero bleed into Storefront (`covie_theme`) or Admin (`covie_admin_theme`).
- **Server-Auth Nested Seller Layout (`apps/web-mercur/src/app/seller/layout.tsx`):** Independent full-viewport shell (zero Storefront header/footer/cart; public `/sellers/[id]` unaffected), server-validates `/api/v1/me` & `/api/v1/me/merchants`, handles unauthenticated redirect (`/login?next=/seller`), zero-merchant onboarding state (`seller-no-merchant-state`), and allowlist-validated `covie_seller_merchant_id` cookie.
- **Ported Mercur Vendor Core Modules (`apps/web-mercur/src/components/seller-core/`):**
  - `shell.tsx` (`M/components/layout/shell/shell.tsx` — L1): `220px` desktop rail collapsing to `52px` icon rail, mobile Radix Dialog slide-over (`max-w-[304px]`), `Topbar` with `SidebarLeft` toggle + `TriangleRightMini` breadcrumbs + role/status badges + Storefront link + isolated theme toggle, `max-w-[1600px] p-3` gutter, route permission guard.
  - `main-layout.tsx` (`M/components/layout/main-layout/main-layout.tsx` + `user-menu/user-menu.tsx` — L1): Merchant switcher dropdown, accent-insensitive `Ctrl+K` command palette, `Shift+?` & `G+*` keyboard shortcuts, permission-filtered collapsible `SidebarGroup`s, `UserMenu`.
  - `nav-item.tsx` (`M/components/layout/nav-item/nav-item.tsx` — L1) + `sidebar-provider.tsx` (`dashboard-shared/providers/sidebar-provider/` — L1) + `page-layouts.tsx` (`single-column-page.tsx`, `two-column-page.tsx`, `section-row.tsx` — L0/L1) + `route-permissions.ts` (`M/lib/permissions/route-permissions.ts` + `can-reach-route.ts` — L1 aligned with `MerchantAccessPolicy.allows`).
  - `seller-context.tsx` + `seller-api.ts` + `seller-constants.ts`: Persistent merchant scope with `AbortSignal` stale-request isolation and server-allowlist `?merchantId=` validation.
- **Upgraded Seller Overview (`apps/web-mercur/src/app/seller/page.tsx`) & Billing Return (`/seller/billing/return`):** Honest KPI totals vs sample labels (errors never masked as `0`), real `OrderPricingResponse` extraction (`170.000 ₫` valid 30d GMV, `85.000 ₫ + Phí giao hàng đang thỏa thuận` per `POL-06`), `7d/30d/90d` tabs, Recharts area/bar charts, and Seller-scoped order links.

### Phase 02 Verification Commands & Exit Codes

| Command | Exit Code | Result |
|---|---:|---|
| `pnpm --dir apps/web-mercur build && pnpm --dir apps/web-mercur typecheck && pnpm --dir apps/web-mercur lint` | `0` | 51/51 routes built, 0 TS errors, 0 ESLint errors |
| `node apps/web-mercur/scripts/qa/verify-seller-core.mjs` | `0` | **`11/11 PASS`** (Guest redirect, Buyer no-merchant, 220→52px rail persistence, `Ctrl+K` Vietnamese search, invalid `?merchantId=` guard, isolated `covie_seller_theme`, `/seller/billing/return`, public `/sellers/[id]` isolation, 390/768/1366/1920/2560px responsive + mobile drawer, 0 console/page errors) |
| `pnpm --dir apps/web-mercur qa:admin:e2e` | `0` | **`16/16 PASS`** (Zero regression on Admin 24 routes, Storefront `/`, Seller `/seller`) |

- **Visual Evidence (`.local/continuous-v3/phase-02/visual/`):** `seller-overview-1366-light.png`, `seller-overview-1366-dark.png`, `seller-overview-1366-collapsed.png`, `seller-overview-390-mobile-light.png`, `seller-overview-390-drawer.png`, `seller-overview-768-tablet-light.png`, `seller-overview-1920-desktop-light.png`, `seller-overview-2560-wide-light.png`.


---

## Phase 03 — Full Seller UI Screens (`S01..S72`) — **TECH_PASS**

### Scope & Legacy Parity Delivered (23 Seller Routes on Mercur Vendor Core)
- **Complete Screen Families:** `/seller` (with Setup Checklist `S05`), `/seller/analytics`, `/seller/orders`, `/seller/orders/[orderId]` (true Seller detail with server-driven `allowedActions`, never Buyer `/orders/[id]`), `/seller/catalog`, `/seller/catalog/new`, `/seller/catalog/[itemId]`, `/seller/inventory`, `/seller/locations`, `/seller/locations/new`, `/seller/locations/[locationId]` (`general`, `delivery`, `shipping`, `hours` tabs), `/seller/needs`, `/seller/support`, `/seller/promotions`, `/seller/ads`, `/seller/billing`, `/seller/billing/return`, `/seller/reputation`, `/seller/notices`, `/seller/settings`, `/seller/team`, `/seller/settings/team`, `/seller/error.tsx`, and legacy URL redirect adapter `/seller/[merchantId]/[[...slug]]`.
- **72/72 Seller IDs Mapped (`docs/continuous-v3/COVERAGE.csv`):** All `S01..S72` mapped with explicit distinction between verified read/write APIs, Phase 04 write-test targets, honest unavailable (`S35`), and policy-deferred (`S29`).
- **Source Provenance (`docs/continuous-v3/SOURCE_MAP.csv`):** 16 Phase 03 screen family entries traced to pinned `01-mercur@fd2167a1` and `04-orbynadmin@6c2796f7` files.

### Phase 03 Verification Commands & Exit Codes

| Command | Exit Code | Result |
|---|---:|---|
| `pnpm --dir apps/web-mercur build && pnpm --dir apps/web-mercur typecheck && pnpm --dir apps/web-mercur lint` | `0` | 60/60 routes built (23 Seller routes), 0 TS errors, 0 ESLint errors |
| `node apps/web-mercur/scripts/qa/verify-seller-screens.mjs` | `0` | **`10/10 PASS`** (`22/22` static/dynamic/alias routes clean, Setup Checklist visible, Seller order click-through verified, 4 location tabs verified, legacy `/seller/[merchantId]/*` redirects verified, isolated promo write+delete verified, 5 dark & 4 mobile 390px captures <=6px overflow, **0** console/page errors) |
| `pnpm --dir apps/web-mercur qa:admin:e2e` | `0` | **`16/16 PASS`** (Zero regression on Admin 24 routes, Storefront `/`, Seller `/seller`) |

- **Visual Evidence (`.local/continuous-v3/phase-03/visual/`):** 27 desktop light/dark & mobile 390px screenshots inspected (`01-overview` through `27-settings-mobile-390`).


---

## Phase 04 — Seller API Integration & Backend Completion (`SBE-01..SBE-07`) — **TECH_PASS**

### Real Bugs Found & Fixed During Live Contract Audit & E2E
1. **`seller/inventory/page.tsx` (`S33`):** `MerchantInventoryController.setStock` requires `@RequestHeader("Idempotency-Key")`; wired `Idempotency-Key: crypto.randomUUID()` into `handleSetStock`.
2. **`seller/catalog/new/page.tsx` (`S18–S23`):** `CatalogCreateService` requires either `options: [], variants: []` with `variantClientKey: "__default__"` OR both `options` and `variants` supplied together; fixed payload builder so single-variant and custom-variant creations both return HTTP `201`.
3. **`seller/analytics/page.tsx` (`S04`):** Added CSV formula-injection neutralization (`csvSafeCell` prefixing leading `=`, `+`, `-`, `@`, `\t`, `\r` with `'`).
4. **OpenAPI & Client Sync:** Verified `pnpm api-client:check` passes with `0` drift; zero new DB migrations required (all Seller operations backed by existing Spring Boot `V042` endpoints).

### Phase 04 Verification Commands & Exit Codes

| Command | Exit Code | Result |
|---|---:|---|
| `pnpm api-client:check` | `0` | OpenAPI TypeScript client synchronized, 0 errors |
| `pnpm --dir apps/web-mercur build && typecheck && lint` | `0` | 60/60 routes built, 0 TS errors, 0 ESLint errors |
| `pnpm --dir apps/web-mercur qa:seller:audit` | `0` | **`72/72` IDs** reconciled (`63 VERIFIED`, `8 UI_VERIFIED`, `1 DEFERRED_POLICY [S29]`), `23` Seller routes, `0` mock imports, `0` secret hits |
| `pnpm --dir apps/web-mercur qa:seller:e2e` | `0` | **`6/6 PASS`**: `SBE-AUTH-MATRIX` (`guest=401`, `buyer=404`, `foreign=404`), `SBE-CATALOG-CRUD` (`create=201`, `patch=204`, reload `persisted=true`, `staleEtag=409`, `archive=204`), `SBE-INVENTORY-WRITE` (`set=200`, reload `52`, restore `50`, negative `-5 -> 422`), `SBE-LOCATION-WRITE` (`patch=200`), `SBE-PROMO-CRUD` (`platformBudget=0`, `checkoutEnabled=false`, reload + delete), `SBE-ANALYTICS-CSV` (`rows=6`, `headerOk=true`) |

- **Audit & E2E Evidence:** `.local/continuous-v3/phase-04/seller-audit-report.json`, `.local/continuous-v3/phase-04/seller-e2e-report.json`.


---

## Phase 05 — Buyer Center Completion (`BUI-01..BUI-20`) — **TECH_PASS**

### Scope & Legacy Parity Delivered (Storefront-Native Warm Ivory Buyer Area)
- **Dedicated `BuyerAccountShell` (`apps/web-mercur/src/components/buyer/BuyerAccountShell.tsx`):** Preserves Mercur Storefront Warm Ivory + Signature Flow chrome (zero Admin/Vendor shell) with sticky desktop sidebar + scrollable mobile nav pills connecting `/account`, `/orders`, `/me/addresses`, `/needs`, `/me/notifications`, `/me/reputation`, `/me/security/sessions`, and `/policies/returns`.
- **Fixed `MoneyValue` Formatting (`apps/web-mercur/src/lib/covie-api.ts`):** Upgraded `formatVnd()` + `extractMoneyAmount()` so nested Spring Boot `Money` DTOs (`{ amount, currency }`) render cleanly across `/orders` and `/orders/[id]` with zero `NaN` and explicit `POL-06` `"+ Phí giao hàng đang thỏa thuận"` + `POL-02` direct payment vs fulfillment separation.
- **Restored Legacy Buyer Routes:** Standalone `/me/addresses` CRUD, `/me/notifications` with unread filter & mark-read, `/me/reputation` (`POL-07` `< 3` eligible orders → `"Chưa đủ dữ liệu"`), `/me/security/sessions` with single/bulk revoke, live `PATCH /api/v1/me` profile editor on `/account`, and legacy URL redirects `/me` → `/account`, `/needs/new` → `/needs?create=1`, `/orders/[id]/review` → `/orders/[id]#review`.
- **Honest Posture (`BUI-14/BUI-15`):** Favorites & Store Follows clearly marked as unavailable in current backend release with zero fake counts.

### Phase 05 Verification Commands & Exit Codes

| Command | Exit Code | Result |
|---|---:|---|
| `pnpm --dir apps/web-mercur build && typecheck && lint` | `0` | 65/65 routes built, 0 TS errors, 0 ESLint errors |
| `pnpm --dir apps/web-mercur qa:buyer:e2e` | `0` | **`7/7 PASS`**: `BUI-GUEST-GUARD` (`401` API + auth prompt), `BUI-ROUTES-DESKTOP` (`11/11` routes clean, 0 `NaN`, Storefront chrome, `<=4px` overflow), `BUI-PROFILE-WRITE` (`patch=200`, reload persisted, restored), `BUI-ADDRESS-CRUD` (`create=200`, reload persisted, deleted), `BUI-CROSS-ACCOUNT-DENY` (`sellerOnBuyerAddr=404`, `buyerOnForeignOrder=404`, `buyerOnAdmin=403`), `BUI-MOBILE-390` (`3/3` routes `<=4px` overflow), `BUI-CLEAN-RUNTIME` (`0` console/page errors) |

- **Visual & Report Evidence:** `.local/continuous-v3/phase-05/buyer-center-qa-report.json` + 11 desktop & mobile screenshots in `.local/continuous-v3/phase-05/visual/`.


---

## Phase 06 — Storefront Completion, SEO & Lab Performance (`SF-01..SF-20`) — **TECH_PASS**

### Real SEO & Storefront Fixes Delivered (Zero Redesign; Signature Flow + Warm Ivory + Hero 2.5D Preserved)
- **Per-Route SEO Canonicals (`SF-19`):** Fixed `(storefront)/layout.tsx` so child pages no longer inherit a hard homepage canonical; added explicit per-route `generateMetadata()` with relative canonicals on `/` (`canonicalBaseUrl`), `/categories/[slug]`, `/products/[id]`, and `/sellers/[id]`.
- **Crawl Hygiene (`robots.ts` & `sitemap.ts`):** Updated `apps/web-mercur/src/app/robots.ts` to disallow private/internal paths (`/admin`, `/seller`, `/account`, `/me`, `/orders`, `/cart`, `/checkout`, `/api`) and added dynamic `apps/web-mercur/src/app/sitemap.ts`; confirmed `robots: { index: false, follow: false }` on both `admin/layout.tsx` and `seller/layout.tsx`.
- **Lab Performance Proxy (1440×900, localhost production build — NOT production field metrics):** Homepage `/` measured `navMs = 1331ms`, `FCP = 544ms`, `LCP = 544ms`, `CLS = 0.0006`, `canvas = 0` (zero Three.js/WebGL), `overflow = 0px`.

### Phase 06 Verification Commands & Exit Codes

| Command | Exit Code | Result |
|---|---:|---|
| `pnpm --dir apps/web-mercur build && typecheck && lint` | `0` | 65/65 routes + `/robots.txt` + `/sitemap.xml` built, 0 TS/ESLint errors |
| `pnpm --dir apps/web-mercur qa:storefront:e2e` | `0` | **`6/6 PASS`**: `SF-HOME-HERO-PERF`, `SF-LEGACY-ITEM-REDIRECT`, `SF-SEO-CANONICAL-ROBOTS-SITEMAP` (4 distinct canonicals + robots disallow + XML sitemap), `SF-POLICIES-RETURNS` (2h/7d windows live), `SF-MOBILE-390` (3/3 `<=4px`), `SF-CLEAN-RUNTIME` (`0` console/page errors) |

- **Visual & Report Evidence:** `.local/continuous-v3/phase-06/storefront-qa-report.json` + 7 desktop/mobile captures in `.local/continuous-v3/phase-06/visual/`.


---

## Phase 07 — End-to-End Cross-Role Integration (`X01..X16`) — **TECH_PASS**

### Real Contract Bug Found & Fixed During Phase 07
- **`apps/web-mercur/src/app/seller/catalog/new/page.tsx` & `inventory/page.tsx`:** Backend `InventoryMode` enum is `{ TRACKED, UNTRACKED }` (not `UNLIMITED`); fixed payload & dropdown so Service & Untracked Product creations succeed with HTTP `201`.

### Phase 07 Verification Commands & Exit Codes

| Command | Exit Code | Result |
|---|---:|---|
| `pnpm --dir apps/web-mercur qa:cross-role:e2e` | `0` | **`6/6 PASS`** across 3 independent BrowserContexts (Buyer, Seller, Admin): `X01` (`create=201 → publish=204 → buyer=200 → pause=204 → buyer=404 → archive=204`), `X02` (`cart=201 → preview=200 → commit=201 → sellerUi=true → reject=200 → buyer=REJECTED_BY_SELLER → admin=200`), `X03` (`sameId=true` on idempotent retry + `badQtyPreview=422`), `X04` (Service + Resale distinct PDP), `X05` (`Buyer need → Seller discover+quote=201 → Buyer sees quote → Admin sees need`), `X09` (`adminModerationApi=200`) |
| `pnpm --dir apps/web-mercur qa:phase05:e2e` | `0` | **`19/19 PASS`**: `X06` (3-session Buyer → Seller → `SUPPORT`-only CSKH → Buyer/Seller re-login with 2 direct refund milestones & zero internal note leak), `X07` (POL-04 promo draft 0 ₫), `X10` (all 5 CMS/SEO slots verified live & restored), `X11` (`SUPPORT`-only 403 on Finance/Access) |
| Combined Phase 01–07 Suites (`X08, X11–X16`) | `0` | `verify-admin-hardening.mjs` (`7/7`), `qa:admin:e2e` (`16/16`), `verify-seller-core.mjs` (`11/11`), `verify-seller-screens.mjs` (`10/10`), `qa:seller:e2e` (`6/6`), `qa:buyer:e2e` (`7/7`), `qa:storefront:e2e` (`6/6`) |

- **Evidence:** `.local/continuous-v3/phase-07/cross-role-qa-report.json` + screenshots in `.local/continuous-v3/phase-07/visual/`, `.local/admin-console-v2/phase-05/e2e/phase05-e2e-report.json`. Reserved Owner order `UI-ORD-P05-OWNER` untouched.


---

## Phase 08 — Release Readiness Dossier (`REL-01..REL-10`) — **TECH_PASS**

> **Release Decision:** **`READY_FOR_OWNER_REVIEW`** (Development & Isolated Local Rehearsal Only)
> **Production Posture:** **`PRODUCTION_NOT_DEPLOYED` / `NOT_APPROVED`** — Zero production deployment, zero live payments/payouts, zero writes to `covie_demo_recovered`, zero changes to applied migrations `V001–V040`, zero git commit/push/merge performed without Owner authorization.

### 1. Release Gate Matrix (`REL-01..REL-10`)

| ID | Area | Status | Verified Evidence & Limitations |
|---|---|---|---|
| **REL-01** | Inventory & Dead Code Cleanup | **PASS** | Active unified runtime = `apps/web-mercur` (`:3001`, 65 dynamic routes + `robots.txt` + `sitemap.xml`). Legacy `apps/web` (`:3000`) intentionally preserved intact until Owner approves retirement after checking CI/launcher refs. 5 dead mock files deleted in Phase 01; `0` mock imports in Admin/Seller/Buyer/Storefront (`qa:admin:audit`, `qa:seller:audit`). |
| **REL-02** | Build Reproducibility & Contracts | **PASS** | `pnpm --dir apps/web-mercur build && typecheck && lint` (`EXIT=0`, 0 TS/ESLint errors); `pnpm api-client:check` (`EXIT=0`, 0 OpenAPI drift); `apps/api` working tree has **0 Java/SQL diffs** vs verified `V042` full Maven regression (`1,241` tests, `0` failures, `0` errors, `19` opt-in skips, `BUILD SUCCESS`) + Phase 01 targeted backend suite (`14/14 PASS`, `0` skipped). |
| **REL-03** | Security & Secret Hygiene | **PASS** | Backend deny-by-default RBAC (`401`/`403`/`404` anti-enumeration), HttpOnly JWT + `X-CSRF-Token`, fail-closed Admin `access/me`, CSV formula neutralization, `gitleaks` (`0` leaks across `apps/web-mercur/src`, `scripts/qa`, `docs/continuous-v3`; exit codes `0,0,0`), `qa:admin:audit` (`0` secrets), `qa:seller:audit` (`0` secrets). |
| **REL-04** | Database & Backup/Restore Drill | **PASS** | 5 Flyway lineages verified to `V042` (`MigrationLineageIntegrationTest`, `BillingPopulatedMigrationUpgradeTest`, `SocialPopulatedMigrationUpgradeTest`). Safe local `pg_dump` → disposable `covie_restore_drill` `pg_restore` verified **`42/42` Flyway migrations**, **`16` orders**, **`UI-ORD-P05-OWNER`** intact, **`RTO = 2.67s`**; temporary DB & dump deleted cleanly. Dedicated external staging server not provisioned (**`BLOCKED_EXTERNAL_ENV`** for cloud staging; isolated local rehearsal completed). |
| **REL-05** | Performance (Lab Proxy — Not Field) | **PASS** | Phase 01 Admin nav improved `-19.1%` to `-28.5%`, FCP/LCP `-17.7%` to `-45.2%`, `-51 KB` JS, `CLS <= 0.0076`. Phase 06 Storefront `/` lab proxy: `FCP = 544ms`, `LCP = 544ms`, `CLS = 0.0006`, `canvas = 0`, `overflow = 0px`. Note: Lab proxies on localhost production build — **no field INP/CrUX data exists yet** (unreleased). |
| **REL-06** | Bounded Local Load & Concurrency | **PASS** | 30 requests × 6 concurrent each against local API/Next.js (`.local/continuous-v3/phase-08/load-probe-report.json`): `/actuator/health` (`p50=11ms, p95=38ms, 0 err`), `/api/v1/categories` (`p50=7ms, p95=9ms, 0 err`), `/api/v1/catalog/items` (`p50=8ms, p95=14ms, 0 err`), `/` (`p50=194ms, p95=257ms, 0 err`), `/categories` (`p50=162ms, p95=185ms, 0 err`). |
| **REL-07** | Observability & Health | **PASS** | `/actuator/health` returns `{"groups":["liveness","readiness"],"status":"UP"}`; Admin `/admin/system-health` probes live endpoints truthfully with zero mock fallback; `N03` SMTP clearly marked `MOCK_DEV · Read-only` (`••••`). |
| **REL-08** | Operational Safety & Feature Flags | **PASS** | All gated flags remain **OFF** (`PAYOS_PAYMENT_ENABLED`, `COVIE_BILLING_RELEASE_APPROVED`, `COVIE_BILLING_RECONCILE_ENABLED`, `covie.reputation.allow-maintenance-rebuild`, Social V2 video/caption). `POL-01..POL-07` enforced (0% commission, direct payment ≠ completed, 2h/7d/48h/24h complaints, merchant-funded draft-only promos, 4 fixed Admin groups, null negotiated shipping, honest `<3` orders reputation). |
| **REL-09** | Visual, Responsive & SEO Isolation | **PASS** | 3 isolated themes (`covie_theme`, `covie_admin_theme`, `covie_seller_theme`) across 390–2560px; zero Storefront chrome in Admin/Seller; per-route SEO canonicals on `/`, `/categories/[slug]`, `/products/[id]`, `/sellers/[id]`; `/robots.txt` disallows private routes; `/sitemap.xml` live; `noindex, nofollow` on `/admin` & `/seller`. |
| **REL-10** | Release Dossier & Rollback | **PASS** | Full provenance in [SOURCE_MAP.csv](file:///e:/WebApp/CoVie/docs/continuous-v3/SOURCE_MAP.csv) (`75` rows), full 238-ID ledger in [COVERAGE.csv](file:///e:/WebApp/CoVie/docs/continuous-v3/COVERAGE.csv), rollback procedure preserved (`git revert` frontend commit; **0 DB migrations added** so zero schema rollback required). |

---

### 2. Master Coverage Breakdown (`238` Tracked IDs — Separated Honestly, No Combined % Score)

| Domain | Total IDs | `VERIFIED` (Real API/UI Runtime) | `UI_VERIFIED` | `MOCK_DEV_READONLY` | `OWNER_APPROVED_POLICY_DEFERRED` | `TECHNICAL_GAP_NO_BACKEND` | `BLOCKED` |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Admin Console V2 (`A01..N07`)** | **110** | `103` (`70` read + `33` write) | `0` | `1` (`N03` SMTP masked) | `6` (`C09, E08, G03, G05, G09, H06` — `POL-01/02/04/07`) | `0` | `0` |
| **Seller Center (`S01..S72`)** | **72** | `70` | `0` | `0` | `0` | `2` (`S29` catalog bulk, `S35` inventory movement history GET) | `0` |
| **Buyer Center (`BUI-01..BUI-20`)** | **20** | `18` | `0` | `0` | `0` | `2` (`BUI-14` favorites, `BUI-15` store follows) | `0` |
| **Storefront (`SF-01..SF-20`)** | **20** | `20` | `0` | `0` | `0` | `0` | `0` |
| **Cross-Role Journeys (`X01..X16`)** | **16** | `16` | `0` | `0` | `0` | `0` | `0` |
| **TOTAL (`docs/continuous-v3/COVERAGE.csv`)** | **238** | **227** | **0** | **1** | **6** | **4** | **0** |

> **Honest Separation Note:** Unlike the initial Phase 08 table, `COVERAGE.csv` now strictly separates the **6 Owner-approved business-policy deferrals** (`C09, E08, G03, G05, G09, H06` under locked `POL-01..POL-07`) from the **4 technical backend gaps** (`S29, S35, BUI-14, BUI-15` where no backend API endpoint exists yet — NOT business policy deferrals). All 7 previously `UI_VERIFIED` Seller IDs with real backend APIs (`S10, S11, S12, S15, S19, S45, S54`) have been runtime-verified via UI + real APIs and upgraded to `VERIFIED`; `S35` was honestly reclassified from `UI_VERIFIED` to `TECHNICAL_GAP_NO_BACKEND` (`InventoryMovementRepository` is internal-only with no GET endpoint).

---

## Final Acceptance & Stabilization Pass (2026-12-17) — **TECH_PASS (LOCAL DEV)**

### 1. Real Bugs Found & Fixed During Stabilization Audit
1. **`S19` Real Catalog Media Upload UI (`apps/web-mercur/src/components/seller-core/catalog-media-uploader.tsx`, `seller/catalog/new/page.tsx`, `seller/catalog/[itemId]/page.tsx`):** Implemented 3-step presigned upload (`POST /api/v1/media/uploads` with `CATALOG_IMAGE` → `PUT` to MinIO `uploadUrl` with `requiredHeaders` → `POST /api/v1/media/{id}/complete`) with JPG/PNG/WebP + 10MB validation, reorder/remove, and `URL.revokeObjectURL` cleanup. Verified live (`init=201, complete=200, uploadedUi=1, persisted=1, archive=204`).
2. **Buyer Order Cancellation Validation Bug (`apps/web-mercur/src/app/(storefront)/orders/[id]/page.tsx`):** Fixed `REQUEST_CANCELLATION` / `CANCEL` payload from `{ reason }` to backend-required `{ reasonCode: 'BUYER_REQUEST', note }` per `CancellationRequestBody.java`. Verified live (`buyerReqCancel=200 → sellerAcceptCancel=200 → CANCELLED_BY_BUYER_AFTER_CONFIRMATION`).
3. **Seller `SERVICE` Creation Validation Bug (`apps/web-mercur/src/app/seller/catalog/new/page.tsx`):** Fixed `inventoryMode: itemMode === 'SERVICE' ? null : inventoryMode` per `CatalogCreateService.validateOfferType` (`"Service offer must not define inventory mode."`). Verified live in `S12-SERVICE-ORDER-UI-FLOW`.
4. **Raw English Order Status Enum Leak (`apps/web-mercur/src/lib/order-status.ts`, `apps/web-mercur/src/app/seller/page.tsx`):** Visual inspection of `seller-overview-dark-768.png` caught raw `CANCELLED_BY_BUYER_AFTER_CONFIRMATION` and `REJECTED_BY_SELLER` badges on `/seller`; expanded unified `formatOrderStatusVi()` dictionary and wired `/seller` overview to it (zero raw enums across Storefront, Buyer, Seller, Admin).
5. **Cross-Surface Dark-Mode CSS Bleed (`apps/web-mercur/src/app/covie-colors.css`):** Visual inspection of `seller-catalog-light-1920.png` and `admin-dashboard-light-1920.png` caught unscoped `html.dark header / input / .bg-white` Storefront rules bleeding `#151c19`/`#1d2622` into `[data-mercur-seller]` and `[data-orbyn-admin]`. Scoped all Storefront dark overrides to `html.dark:not([data-orbyn-admin-theme]):not([data-mercur-seller-theme])` and visually re-verified pure Light & Dark palettes across all 4 surfaces.
6. **Archived Items in Seller Inventory (`apps/web-mercur/src/app/seller/inventory/page.tsx`, `scripts/qa/verify-seller-e2e.mjs`):** `GET /merchants/{id}/inventory` includes archived catalog items whose `/set-stock` returns HTTP `404`; updated `/seller/inventory` to cross-filter against usable non-archived `/catalog-items` so Sellers only edit valid active/draft/paused stock rows.
7. **`SOURCE_MAP.csv` Real-Tree Provenance Fixes (`docs/continuous-v3/SOURCE_MAP.csv`, `apps/web-mercur/scripts/qa/audit-source-map.mjs`):** Automated `git cat-file -e <sha>:<path>` auditor caught and fixed 10 invalid upstream paths (`AD-SIDEBAR` combined path + `S07..S66` using `packages/vendor/src/routes/...` instead of actual `packages/vendor/src/pages/...` in `01-mercur@fd2167a1`) and 1 unquoted-comma shift (`BUI-13-18`). Re-verified **`75/75 PASS`**.
8. **Legacy `apps/web` Safe Retirement Plan ([LEGACY_WEB_RETIREMENT_PLAN.md](file:///e:/WebApp/CoVie/docs/continuous-v3/LEGACY_WEB_RETIREMENT_PLAN.md)):** Audited all CI/Docker/Playwright/OAuth/launcher dependencies on `apps/web` and documented a 5-step cutover plan **without deleting `apps/web`**.

### 2. Complete Final Verification Suite Summary (All Exit Code `0`)

| Suite / Command | Result | Evidence Path |
|---|---|---|
| `pnpm --dir apps/web-mercur typecheck && lint && build` | `65` routes + `robots.txt` + `sitemap.xml`, `0` TS/ESLint errors | Live stdout |
| `pnpm api-client:check` | `0` OpenAPI drift | Live stdout |
| `pnpm --dir apps/web-mercur qa:source-map:audit` | **`75/75 PASS`** (`0` bad upstream, `0` bad target, `0` bad evidence) | Live stdout |
| `pnpm --dir apps/web-mercur qa:admin:audit` | **`110/110` IDs, `24/24` routes, `0` secrets** | Live stdout |
| `pnpm --dir apps/web-mercur qa:seller:audit` | **`72/72` IDs (`70 VERIFIED`, `2 TECHNICAL_GAP_NO_BACKEND`), `23` routes, `0` mocks, `0` secrets** | `.local/continuous-v3/phase-04/seller-audit-report.json` |
| `pnpm --dir apps/web-mercur qa:stabilization:e2e` | **`7/7 PASS`** (`S10, S11, S12, S15, S19, S45, S54` + 7 4-surface Light/Dark captures visually verified) | `.local/continuous-v3/stabilization/stabilization-qa-report.json` |
| `node apps/web-mercur/scripts/qa/verify-admin-hardening.mjs` | **`7/7 PASS`** | `.local/continuous-v3/phase-01/hardening-qa-report.json` |
| `node apps/web-mercur/scripts/qa/verify-seller-core.mjs` | **`11/11 PASS`** | `.local/continuous-v3/phase-02/seller-core-qa-report.json` |
| `pnpm --dir apps/web-mercur qa:admin:e2e` | **`16/16 PASS`** | `.local/admin-console-v2/phase-04/review-fixes/qa-report.json` |
| `pnpm --dir apps/web-mercur qa:phase05:e2e` | **`19/19 PASS`** | `.local/admin-console-v2/phase-05/e2e/phase05-e2e-report.json` |
| `pnpm --dir apps/web-mercur qa:seller:e2e` | **`6/6 PASS`** | `.local/continuous-v3/phase-04/seller-e2e-report.json` |
| `pnpm --dir apps/web-mercur qa:buyer:e2e` | **`7/7 PASS`** | `.local/continuous-v3/phase-05/buyer-center-qa-report.json` |
| `pnpm --dir apps/web-mercur qa:storefront:e2e` | **`6/6 PASS`** (`FCP/LCP 532ms`, `CLS 0.0006`, `canvas 0`) | `.local/continuous-v3/phase-06/storefront-qa-report.json` |
| `pnpm --dir apps/web-mercur qa:cross-role:e2e` | **`6/6 PASS`** | `.local/continuous-v3/phase-07/cross-role-qa-report.json` |
| `gitleaks detect` / `gitleaks protect --staged` | **`0` leaks** (`EXIT=0`) | Live stdout |
| Backend Flyway/RBAC targeted suite + Full `V042` baseline (0 Java diffs) | `14/14 PASS` (Phase 01) + `1,241/1,241 PASS` (`19` opt-in skips) | `.local/continuous-v3/phase-01/backend-phase01-verify.log` |
| Postgres Backup/Restore Drill (`covie_restore_drill`) | `42/42` Flyway, `16` orders, `UI-ORD-P05-OWNER` intact, `RTO = 2.67s` | Live stdout |

### 3. Human Decisions Remaining (Outside Automated Local Scope)
1. **Owner Visual & Functional Sign-off:** Review live app on `http://localhost:3001` (Storefront `/`, Buyer `/account`, Seller `/seller`, Admin `/admin`).
2. **Legacy `apps/web` Retirement Execution:** Review [LEGACY_WEB_RETIREMENT_PLAN.md](file:///e:/WebApp/CoVie/docs/continuous-v3/LEGACY_WEB_RETIREMENT_PLAN.md) and approve when to execute Steps 1–5 (`apps/web` remains untouched).
3. **4 Technical Backend Gaps (`S29, S35, BUI-14, BUI-15`):** Decide whether to schedule backend endpoints in a future sprint or keep explicitly marked unavailable.
4. **Separate Production Release & Policy Flags Sign-off:** Production deployment, cloud staging provisioning, real payment/billing flags, and the 6 Owner-deferred policy items (`C09, E08, G03, G05, G09, H06`) remain **NOT APPROVED / NOT DEPLOYED**.

---

## `UI_HARDENING` — Design System Hardening & Seller Center Polish (`UI-01..UI-12`) — **TECH_PASS (`READY_FOR_OWNER_REVIEW`, `DEV_ONLY`)**

> **Baseline HEAD:** `8af9c4060f4d0d3e4ba1a3a4f670737789b35ae3` · **Date:** 2026-12-17  
> **Evidence Manifest:** [docs/continuous-v3/evidence/ui-hardening/MANIFEST.md](file:///e:/WebApp/CoVie/docs/continuous-v3/evidence/ui-hardening/MANIFEST.md)

| Track | Scope | Status | Key Deliverables & Verified Proof |
|---|---|---|---|
| **Phase A (P0)** | Portal selectors, layering, CSS isolation, radius (`UI-01..03`) | **PASS** | Fixed root+descendant portal selectors (`.ms-flyout`, `.ms-modal`, `.ms-tooltip`) in `mercur-seller.css`, added `--radius: 0.625rem` + Tailwind `var(--radius, 0.5rem)` fallback, unified z-index layers (`50/55/60/65`), audited all 4 surfaces. Computed style BEFORE→AFTER: merchant menu `rgba(0,0,0,0) → rgb(255,255,255)`, `btn=0px → 8px`, `badge=0px → 9999px`, `menu=0px → 12px`, `cmd=14px`. |
| **Phase B (P0)** | Single enum/role map + Backend Merchant Analytics (`UI-07..08`) | **PASS** | Expanded `src/lib/order-status.ts` to cover all 17 canonical `OrderStatus` + `MerchantRole` + merchant/invoice/listing/location/moderation/shipping enums (unknown → `"Chưa xác định"`). Added read-only `MerchantAnalyticsController` & `MerchantAnalyticsService` (`/api/v1/merchants/{merchantId}/analytics/overview` & `/export.csv`) with exact `7/30/90` `Asia/Ho_Chi_Minh` buckets, exact exclusion of cancelled/rejected/expired orders (`1.040.000 ₫` vs inflated `2.145.000 ₫`), `POL-06` `null` shipping preservation, STAFF location scoping, and synchronized CSV export. `MerchantAnalyticsIntegrationTest` verified **55 orders (>50 cap)** (`1/1 PASS`, `EXIT=0`); OpenAPI & `@covie/api-client` regenerated (`0` drift). |
| **Phase C (P1)** | Seller Design System Refinement across 23 routes (`UI-04..06, 09..10`) | **PASS** | Refined Mercur Vendor tokens (`#F6F7F6` canvas, `#FFFFFF` cards, `#25322D` ink, `#047857` brand interactive, `#E5EFEA` active nav pill with 3px indicator, semantic status bars), standardized `MercurButton`/`MercurBadge`/`MercurEmptyState`, upgraded typography hierarchy (`22–24px` H1, `14px` nav, `13.5px` table, `26–28px` KPI), replaced interpolated daily area line with exact calendar bar chart & non-clipped status rows, `"Xem chi tiết"` for terminal orders, eliminated raw `OWNER`/`ACTIVE`/`PAID` across Seller screens. |
| **Phase D (P0/P1)** | Interactive QA, Computed-Style Assertions & Full Regression (`UI-11..12`) | **PASS** | Added `pnpm --dir apps/web-mercur qa:ui:hardening` (`verify-ui-hardening.mjs`): `8/8 PASS` (computed alpha/radius/shadow/`elementFromPoint`/clipping/focus/raw-enums/analytics/360–2560px/zoom-200%/reduced-motion). All **14/14 regression suites PASS (`EXIT=0`)**: `api-client:check`, `qa:source-map:audit (75/75)`, `qa:admin:audit (110/110)`, `qa:seller:audit (72/72)`, `qa:ui:hardening (8/8)`, `verify-admin-hardening (7/7)`, `verify-seller-core (11/11)`, `qa:seller:e2e (6/6)`, `qa:admin:e2e (16/16)`, `qa:phase05:e2e (19/19)`, `qa:buyer:e2e (7/7)`, `qa:storefront:e2e (6/6, FCP/LCP 492ms)`, `qa:cross-role:e2e (6/6)`, `qa:stabilization:e2e (7/7)`. |