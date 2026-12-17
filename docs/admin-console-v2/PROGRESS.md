# CoVie Admin Console V2 — Progress Ledger

> Single Source of Truth for Phases 01–05 execution.
> - **Phases 01–04 UI:** **`OWNER_APPROVED`** (2026-12-17, review-fixes handoff `16/16 PASS`).
> - **Phase 05 (Dev Environment Only):** **`OWNER_APPROVED (DEV_ONLY)`** (2026-12-17 14:21 +07:00) per Owner policy decisions `POL-01..POL-07` in [PHASE05_BACKEND_BACKLOG.md](file:///e:/WebApp/CoVie/docs/admin-console-v2/PHASE05_BACKEND_BACKLOG.md). Verified test case: **`SUP-261217-FF7663`** (order `UI-ORD-P05-E2E`; reserved Owner order `UI-ORD-P05-OWNER` preserved untouched).
> - **Production Release:** **NOT APPROVED / NOT DEPLOYED** — this approval applies strictly to the development environment; production deployment requires separate Owner approval.

---

## 1. Phase Status Summary

| Phase | Spec File | Status | Owner Approval | Completed At | Key Evidence |
|---|---|---|---|---|---|
| Phase 01 — Admin Core & Shell | `01_ADMIN_CORE.md` | **TECH_PASS** | **OWNER_APPROVED** (2026-12-17) | 2026-12-17 | `tsc/eslint/build` exit 0 · OrbynAdmin Core tokens strictly scoped under `[data-orbyn-admin]` |
| Phase 02 — Native Admin Screens | `02_ADMIN_NATIVE_SCREENS.md` | **TECH_PASS** | **OWNER_APPROVED** (2026-12-17) | 2026-12-17 | Real Spring Boot Admin views wired; Dashboard order link -> `/admin/orders/[orderId]/history`; Moderation detail DTO normalized |
| Phase 03 — Marketplace Admin | `03_ADMIN_MARKETPLACE.md` | **TECH_PASS** | **OWNER_APPROVED** (2026-12-17) | 2026-12-17 | `110/110` IDs programmatically audited in [INVENTORY_110.md](file:///e:/WebApp/CoVie/docs/admin-console-v2/INVENTORY_110.md) |
| Phase 04 — Admin UI Completion & Review Fixes | `04_ADMIN_UI_COMPLETION.md` | **TECH_PASS** | **OWNER_APPROVED** (2026-12-17) | 2026-12-17 | `qa:admin:e2e`: **`16/16 PASS`** (24/24 Admin routes preserved, 4-persona RBAC HTTP `401/403/200`) |
| Phase 05 — Backend, Cross-Role & Final Verification | `05_ADMIN_BACKEND.md` | **TECH_PASS (FINAL VERIFIED)** | **OWNER_APPROVED (DEV_ONLY)** (2026-12-17 14:21 +07:00 · Prod Release Pending) | 2026-12-17 | **Full Backend Regression: `1,241` tests, `0` failures, `0` errors, `19` opt-in skips, `BUILD SUCCESS`, `EXIT_CODE=0`** · Test Case **`SUP-261217-FF7663`** (`UI-ORD-P05-E2E`, `RESOLVED`/`DIRECT_REFUND`) · `qa:admin:audit` (`110/110`, `0` secrets) · `qa:admin:e2e` (**`16/16 PASS`**) · `qa:phase05:e2e` (**`19/19 PASS`**: 3-session `SUPPORT`-only + zero internal leak on re-login Buyer/Seller + live public `SITE_NOTICE`/`HERO_TOP`/`HOME_COLLECTION`/`POLICY_RETURNS_NOTE`/`SEO` verified & restored) |

---

## 2. Target Runtime & Safety Posture (`AGENTS.md`)

- **Local Dev Stack:** `apps/web-mercur` (`http://localhost:3001`) + `apps/api` (`http://localhost:8081`), PostgreSQL/PostGIS (`5433`, Flyway `V042`), Redis (`6380`), MinIO (`9000`). Orvetrio (`6379`) untouched.
- **Safety Gates Preserved:** All normal Social, video, money, release, reconciliation, and enforcement flags kept OFF; zero writes to recovered DB; zero real payments/payouts/refund transfers; zero commits/pushes/merges/deploys; zero edits to applied `V001–V040` SQL or checksums (`V042` added under `db/migration/future/`).

---

## 3. Final-Code Verification Record (2026-12-17)

### A. Full Backend Regression (Final Code vs Prior Baseline)
- **Git HEAD:** `576379537acebba94657dbd06cb34a173b9c2800`
- **WorkingTree Status SHA256:** `f10146387c532d41005f789145e1768e433435c86da2c844a7655b122811481d`
- **Exact Command:**
  ```powershell
  cd apps/api
  .\mvnw.cmd "-Dcovie.test.minio-image=cgr.dev/chainguard/minio@sha256:a05a4497e8dce3cb7a7a1bf1872ba5d30ea988f1e8c22c9e0920503761c4b5f1" test
  ```
- **Final Result:** **`Tests run: 1241, Failures: 0, Errors: 0, Skipped: 19` · `BUILD SUCCESS` · `EXIT_CODE=0` · Total time: `11:38 min`**
- **Final Log (new):** `.local/admin-console-v2/phase-05/backend-regression-final-20261217.log`
- **Prior Log (kept intact for comparison):** `.local/admin-console-v2/phase-05/backend-regression-full.log` (`1,238` tests, `4` failures, `5` errors, `19` skips, `BUILD FAILURE`)
- **Media/S3 Root Cause & Resolution (zero weakened assertions):**
  - `S3ObjectStorageTest` & `MediaObjectStorageAcceptanceTest`: prior run timed out pulling `quay.io/minio/minio:RELEASE.2025-04-22T22-12-26Z` from `quay.io`; both tests already accept `-Dcovie.test.minio-image=...`, so passing CoVie's local MinIO image (`cgr.dev/chainguard/minio@sha256:a05a4497e8dce3cb7a7a1bf1872ba5d30ea988f1e8c22c9e0920503761c4b5f1`) ran all assertions cleanly (**6/6 PASS**).
  - `MediaProbeProcessTest`: under heavy Windows CPU contention during the full suite, spawning a child JVM for the non-timeout tests occasionally exceeded `5s`; raising the non-timeout safety ceiling to `15s` (while keeping `terminatesProcessAtDeadline` at `100ms` and every assertion unchanged) resolved the flaky timeout (**4/4 PASS**).

### B. Frontend Build, Audit & E2E Suites (Final Code)
- `pnpm --dir apps/web-mercur typecheck` -> **PASS (`0` errors)**
- `pnpm --dir apps/web-mercur lint` -> **PASS (`0` errors, `1` pre-existing TanStack Table React Compiler warning)**
- `pnpm --dir apps/web-mercur build` -> **PASS (`exit 0`, `50/50` routes cleanly built)**
- `pnpm --dir apps/web-mercur qa:admin:audit` -> **PASS (`110/110` IDs reconciled, `24/24` Admin routes matched, `0` secret leaks)**
- `pnpm --dir apps/web-mercur qa:admin:e2e` -> **`16/16 PASS`** (`.local/admin-console-v2/phase-04/review-fixes/qa-report.json`)
- `pnpm --dir apps/web-mercur qa:phase05:e2e` -> **`19/19 PASS`** (`.local/admin-console-v2/phase-05/e2e/phase05-e2e-report.json`):
  - **3-Session Independent Complaint Lifecycle (`Buyer` -> `Seller` -> `SUPPORT`-only -> Re-login `Buyer` & Re-login `Seller`):** dedicated `ui.support@covie.local` (`globalRoles=["USER"]`, `adminGroups=["SUPPORT"]`, `systemAdmin=false`) verified `HTTP 403` on Finance (`GET /billing/overview`, `POST /billing/finance-access/{id}`) & Access Management (`GET /access/groups`, `PUT /access/groups/{id}`); added internal CSKH note, recorded both direct refund milestones (`Đã đồng ý hoàn` & `Đã xác nhận hoàn`), and resolved case via `/admin/support` UI; fresh re-login Buyer & Seller both saw the public resolution & refund milestones with **zero internal note leak** in DOM or API. Legacy global Admin compatibility preserved (`LegacyAdminGuard PASS`).
  - **All Storefront CMS Blocks & SEO Verified Live on Public Output & Restored:**
    - `SITE_NOTICE` -> verified live on `/` (`[data-testid="storefront-cms-site-notice"]`) -> restored.
    - `HERO_TOP` -> verified live on `/` (`[data-testid="cms-hero-title"]`, `cms-hero-subtitle`, `cms-hero-cta`) -> restored.
    - `HOME_COLLECTION` -> verified live on `/` (`[data-testid="cms-home-collection-title"]`, `cms-home-collection-subtitle`) -> restored.
    - `POLICY_RETURNS_NOTE` -> verified live on `/policies/returns` (`[data-testid="cms-policy-returns-note-title"]`, `cms-policy-returns-note-subtitle`) alongside live FAQs -> restored.
    - `SEO` -> verified live HTML `<title>`, `meta[name="description"]`, `meta[property="og:title"]`, `meta[property="og:description"]`, and `link[rel="canonical"]` on `/` via dynamic `generateMetadata()` in `layout.tsx` -> restored.

---

## 4. Explicit Policy-Deferred Items (6) & Actual Status of `N03`

### A. 6 Items Explicitly Deferred by Owner Policy (`DEFERRED_POLICY`)
1. `G03*` — **Hoa hồng nền tảng** (`POL-01`: 0% mọi ngành hàng; hiển thị nhãn minh bạch `0% · 0 ₫`, hoãn bảng khấu trừ).
2. `G09*` — **Phí dịch vụ / xử lý sàn** (`POL-01`: `0 ₫` mọi ngành hàng; hoãn thu phí xử lý sàn).
3. `G05*` — **Thanh toán / chi trả (payout) cho người bán** (`POL-02`: người mua thanh toán trực tiếp cho cửa hàng; hoãn kỳ chi trả, ngưỡng chi trả và cổng payout).
4. `H06*` — **Thông báo marketing hàng loạt** (`POL-04`: hoãn gửi broadcast marketing; gắn nhãn hoãn trên `/admin/storefront-cms`).
5. `C09*` — **Quản lý thực thể Thương hiệu độc lập** (`POL-07`: hoãn quản lý bảng Brand độc lập).
6. `E08*` — **Phân nhóm khách hàng marketing** (`POL-07`: hoãn customer segments marketing; giữ bộ lọc vai trò/trạng thái ở `E01`).

### B. Actual Status of `N03` (`MOCK_DEV`)
- `N03` (**Cấu hình email SMTP** trên `/admin/system-health`): giữ trạng thái **`MOCK_DEV`** có chủ đích — hiển thị thẻ tích hợp read-only đã che bí mật, **không mở API ghi SMTP trực tuyến** để bảo vệ bí mật hạ tầng theo `AGENTS.md` (0 lộ secret).

---

## 5. Route Inventory Reconciliation

### A. Phase 04 Milestone Preserved (`24 Admin page.tsx` Routes — Verified Separately in `qa:admin:e2e`)
- **20 Standard Static Routes:** `/admin`, `/admin/reports`, `/admin/orders`, `/admin/listings`, `/admin/needs`, `/admin/billing`, `/admin/marketplace-finance`, `/admin/merchants`, `/admin/shops`, `/admin/users`, `/admin/moderation`, `/admin/support`, `/admin/ads`, `/admin/storefront-cms`, `/admin/categories`, `/admin/zones`, `/admin/access`, `/admin/settings`, `/admin/system-health`, `/admin/audit`
- **1 Alias Route:** `/admin/locations`
- **2 Dynamic Detail Routes:** `/admin/orders/[orderId]/history`, `/admin/moderation/[caseId]`
- **1 Server Redirect Route:** `/admin/orders/[orderId]` -> `/admin/orders/[orderId]/history`

### B. Phase 05 New & Enhanced Cross-Role Routes (`qa:phase05:e2e`: `19/19 PASS`)
| Route | Role / Scope | Purpose | Status |
|---|---|---|---|
| `/seller/support` | Seller (`MerchantAccessPolicy`) | View, respond & see public direct refund milestones (`POL-03`, zero internal notes) | **TECH_PASS** |
| `/seller/promotions` | Seller (`MerchantAccessPolicy`) | Create, save, and delete merchant-funded promotion drafts (`POL-04`, `0 ₫` platform budget) | **TECH_PASS** |
| `/orders/[id]` (Enhanced) | Buyer | Open order complaint with `/policies/returns` eligibility check, view CSKH resolution, both direct refund milestones & negotiated shipping notice (`POL-03`, `POL-06`) | **TECH_PASS** |
| `/policies/returns` (Enhanced) | Public | Renders live `POLICY_RETURNS_NOTE` CMS block + live published FAQs from `/api/v1/support/faqs` | **TECH_PASS** |
| `/` & `layout.tsx` (Enhanced) | Public Storefront | Renders live `SITE_NOTICE`, `HERO_TOP`, `HOME_COLLECTION`, and dynamic `<head>` SEO metadata from `/api/v1/storefront/cms` (Warm Ivory Hero v2 & Mega Menu preserved) | **TECH_PASS** |

---

## 6. Owner Acceptance Record & Reserved Dev Fixture

- **Owner Sign-Off:** **`OWNER_APPROVED` (Development Environment Only)** recorded on **2026-12-17 14:21 +07:00**. Production deployment remains explicitly **NOT APPROVED / NOT DEPLOYED**.
- **Verified Cross-Role Test Case (3-Session E2E):** **`SUP-261217-FF7663`** on order `UI-ORD-P05-E2E` (`12121212-1212-4121-8121-121212121291`, `status = RESOLVED`, `resolution_type = DIRECT_REFUND`, 2 separate direct refund milestones recorded by `SUPPORT`-only staff, zero internal note leak on Buyer & Seller re-login).
- **Reserved Untouched Owner Order:** `UI-ORD-P05-OWNER` (`12121212-1212-4121-8121-121212121299`) — `COMPLETED`, `85.000 ₫` + `Phí giao hàng đang thỏa thuận`, `BUYER_CONFIRMED_RECEIVED` within 7-day `GROCERY_HOME` window, `0` active cases.
- **3 Separate Accounts (credentials stored locally in `.local/dev/ui-fixture.json`, never in repo/logs):**
  - Buyer: `buyerEmail` / `buyerPassword` (`ui.buyer@covie.local`)
  - Seller: `sellerEmail` / `sellerPassword` (`ui.seller@covie.local`)
  - SUPPORT-only Staff: `supportEmail` / `supportPassword` (`ui.support@covie.local`, `adminGroups=["SUPPORT"]`, `systemAdmin=false`)
- **Direct URLs:**
  - Buyer Order: `http://localhost:3001/orders/12121212-1212-4121-8121-121212121299`
  - Seller Support: `http://localhost:3001/seller/support`
  - CSKH Support Center: `http://localhost:3001/admin/support`

---

## 7. Evidence Artifacts Index (Zero Secrets)

- **110-ID Inventory:** [INVENTORY_110.md](file:///e:/WebApp/CoVie/docs/admin-console-v2/INVENTORY_110.md) (`33 REAL_WRITE_VERIFIED`, `70 REAL_READ_VERIFIED`, `0 REAL_WRITE_UNVERIFIED`, `0 HYBRID_READ_MOCK`, `1 MOCK_DEV [N03]`, `6 DEFERRED_POLICY`).
- **Contract & Policy Lock:** [PHASE05_BACKEND_BACKLOG.md](file:///e:/WebApp/CoVie/docs/admin-console-v2/PHASE05_BACKEND_BACKLOG.md).
- **Backend Full Regression Log (Final — `EXIT_CODE=0`, `1,241/0/0`):** `.local/admin-console-v2/phase-05/backend-regression-final-20261217.log`.
- **Backend Full Regression Log (Prior — kept for diff):** `.local/admin-console-v2/phase-05/backend-regression-full.log`.
- **Phase 04 Milestone E2E Report (`16/16 PASS`):** `.local/admin-console-v2/phase-04/review-fixes/qa-report.json`.
- **Phase 05 Cross-Role & CMS/SEO E2E Report (`19/19 PASS`):** `.local/admin-console-v2/phase-05/e2e/phase05-e2e-report.json`.
- **Phase 05 Visual Screenshots (`.local/admin-console-v2/phase-05/e2e/`):**
  - `phase05-01-buyer-opened-complaint.png`, `phase05-02-seller-responded.png`, `phase05-03-cskh-support-only-resolved.png`, `phase05-04-buyer-relogin-sees-resolution.png`, `phase05-04b-seller-relogin-sees-resolution.png`
  - `phase05-05-seller-promo-drafts.png`, `phase05-06-admin-access-groups.png`, `phase05-07-admin-support-mobile-390-dark.png`
