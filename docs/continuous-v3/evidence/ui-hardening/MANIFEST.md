# CoVie V3 — UI Hardening & Design System Evidence Manifest

**Generated:** 2026-12-17  
**Baseline HEAD before hardening:** `8af9c4060f4d0d3e4ba1a3a4f670737789b35ae3`  
**Status:** `TECH_PASS` (`READY_FOR_OWNER_REVIEW`, `DEV_ONLY`, `PRODUCTION_NOT_DEPLOYED`)

---

## 1. Computed-Style Proof (BEFORE vs AFTER — Real Chromium Browser)

| Check ID | BEFORE (`--phase=before`, `2/6 PASS`) | AFTER (`--phase=after`, `8/8 PASS`) | Root Cause Fixed |
|---|---|---|---|
| **UI-01 · Portal Opaque & Shadow** | `merchantMenu`: `bg=rgba(0,0,0,0), shadow=none`; `cmdDialog`: `bg=rgba(0,0,0,0), shadow=none`; `merchantDark`: `bg=rgba(0,0,0,0)` | `merchantLight`: `bg=rgb(255,255,255), shadow=true, hitInside=true, clipped=false`; `cmdLight`: `bg=rgb(255,255,255), shadow=true`; `merchantDark`: `bg=rgb(33,33,36)` | Fixed descendant-only CSS selectors (`[data-mercur-seller-portal] .ms-flyout` → compound + descendant `[data-mercur-seller-portal].ms-flyout, [data-mercur-seller-portal] .ms-flyout, [data-mercur-seller] .ms-flyout` + `.ms-modal` + `.ms-tooltip`) |
| **UI-02 · 4-Surface Overlay Inventory** | `tooltip`: `bg=rgba(0,0,0,0)` (transparent!); `mobileDrawer`: `bg=rgb(250,250,250)`; `adminDropdown`: `bg=lab(100 0 0)` | `mobileDrawer`: `bg=rgb(255,255,255)`; `tooltip`: `bg=rgb(255,255,255)`; `adminDropdown`: `bg=lab(100 0 0)`; `focusRestored=true`; unified z-index scale (`50/55/60/65`) + `collisionPadding={8}` | Added `.ms-tooltip`, harmonized portal z-layers, verified Storefront/Buyer/Admin/Seller portals & Escape focus restore |
| **UI-03 · Computed Radius** | Seller `--radius=""` → `btn=0px`, `badge=0px`, `menu=0px` (Tailwind `rounded-md/lg` collapsed to 0px!) | Seller `--radius=".625rem"` → `btn=8px`, `badge=9999px` (pill), `card=12px`, `menu=12px`, `cmd=14px`; Admin `--radius="0.65rem"` untouched | Defined scoped `--radius: 0.625rem` in `mercur-seller.css` + safe `var(--radius, 0.5rem)` fallback in `tailwind.config.ts` |
| **UI-04 · Shared Seller Primitives** | Fragmented inline button/badge/spacing classes across Seller routes | Standardized `MercurButton`, `MercurBadge`, `MercurEmptyState`, `MercurPageHeader`, `MercurContainer`, `SectionRow` in `seller-core/page-layouts.tsx` + harmonized table/input/button rules in `mercur-seller.css` | Centralized primitives on Mercur Vendor Core (`01-mercur@fd2167a1`) |
| **UI-05 · Typography & Vietnamese Legibility** | 11–13px headings/badges/controls; wrapping sidebar badge | Page H1 `22–24px`, Section H2 `15–16px`, Sidebar nav `14px`, Table body `13.5px`, Badge `12px`, KPI `26–28px` tabular-nums, `whitespace-nowrap` pill | Updated `page-layouts.tsx`, `nav-item.tsx`, `shell.tsx`, `mercur-seller.css` |
| **UI-06 · CoVie Brand + Semantic Palette** | Mixed Medusa blue interactive links + brand green + high-contrast gray | Calm `#F6F7F6` canvas / `#FFFFFF` cards / `#25322D` primary ink / `#047857` brand interactive + `#E5EFEA` active nav pill with 3px brand indicator + semantic status bars (emerald/red/amber/slate) | Refined light & dark CSS variables in `mercur-seller.css` |
| **UI-07 · Single Enum & Role Source** | `rawRoleLeak=true` (`Vai trò: OWNER` in merchant switcher, `settings`, `team`; raw `ACTIVE`/`PAID`/`PENDING` in billing/locations/catalog detail) | `rawOrderEnums=[]`, `rawRoleLeak=false`; all 17 `OrderStatus` + `MerchantRole` + merchant/invoice/listing/location/moderation/shipping enums unified in `src/lib/order-status.ts` (unknown → `"Chưa xác định"`) | Expanded `lib/order-status.ts` and replaced ad-hoc maps across Seller routes |
| **UI-08 · Backend Analytics Reconciliation** | Client-side `/orders?limit=50` cap; missing `REJECTED_BY_SELLER` & `CANCELLED_BY_BUYER_AFTER_CONFIRMATION` exclusions inflated 30d value to `2.145.000 ₫`; only 2 X-axis buckets (`16-12..17-12`) interpolated as rising line; Y-axis labels clipped at 110px | New backend `MerchantAnalyticsController` (`/api/v1/merchants/{merchantId}/analytics/overview` & `/export.csv`): exact `7/30/90` calendar buckets (`Asia/Ho_Chi_Minh`), exact `1.040.000 ₫` valid value (excluded `19` cancelled/rejected/expired, preserved `2` negotiated-shipping `null` totals), bar chart (no false interpolation), full non-clipped Vietnamese status rows. `MerchantAnalyticsIntegrationTest` verified **55 orders (>50 cap)**, all 17 statuses, STAFF location restriction, cross-merchant 404, and 56-line synchronized CSV | Added `MerchantAnalyticsController`, `MerchantAnalyticsService`, `MerchantAnalyticsOverviewResponse`, `MerchantAnalyticsIntegrationTest`; regenerated OpenAPI + TypeScript client |
| **UI-09 · Responsive 360–2560 & Zoom 200%** | `maxOverflow=0px` (not tested at 200% zoom) | `maxOverflow=0px` across `360, 390, 768, 1366, 1440, 1920, 2560` + `zoom200Overflow=0px` (`720×450`) | Added responsive padding & flex-nowrap desktop toolbars |
| **UI-10 · Motion & Reduced Motion** | `prefers-reduced-motion` only covered `.ms-sidebar-transition` | `prefers-reduced-motion: reduce` disables transitions/animations across `[data-mercur-seller]` & `[data-mercur-seller-portal]`; verified `sidebarTransitionUnderReducedMotion=0s` | Scoped reduced-motion rules in `mercur-seller.css` |
| **UI-11 · Interactive Computed-Style Tests** | Previous QA only checked `isVisible()` | New `qa:ui:hardening` (`verify-ui-hardening.mjs`) asserts computed alpha, radius, shadow, `elementFromPoint`, viewport clipping, focus return, raw enums, analytics math, zoom, reduced motion (`8/8 PASS`) | Added `apps/web-mercur/scripts/qa/verify-ui-hardening.mjs` |
| **UI-12 · Before/After Visual & Full Regression** | Baseline defects captured in `.local/continuous-v3/ui-hardening/before/visual/` | All AFTER screenshots manually reviewed (light/dark/mobile/menus/tooltips/Admin/Storefront) + **14/14 regression suites PASS (`EXIT=0`)** + `MerchantAnalyticsIntegrationTest` PASS (`1/1`) | Zero regressions on Admin, Buyer, Storefront, or `UI-ORD-P05-OWNER` |

---

## 2. Overlay Inventory (4 Surfaces Audited)

| Surface | Component / Callsite | Portal Attribute / Mechanism | Verified Status |
|---|---|---|---|
| **Seller** | `seller-core/main-layout.tsx` (Merchant Switcher, User Menu) | `RadixDropdown.Portal` + `data-mercur-seller-portal` + `.ms-flyout` (`z-[50]`) | PASS (Light & Dark opaque, shadow, hitInside, Escape focus) |
| **Seller** | `seller-core/main-layout.tsx` (Command Palette `Ctrl+K`, Shortcuts `Shift+?`) | `RadixDialog.Portal` + `data-mercur-seller-portal` + `.ms-modal` (`z-[60]`, overlay `z-[55]`) | PASS (Light & Dark opaque, shadow, non-clipped) |
| **Seller** | `seller-core/nav-item.tsx` (Collapsed 52px Rail Tooltip) | `RadixTooltip.Portal` + `data-mercur-seller-portal` + `.ms-tooltip` (`z-[65]`) | PASS (Opaque `rgb(255,255,255)` + border + shadow) |
| **Seller** | `seller-core/shell.tsx` (Mobile Drawer `< lg`) | `RadixDialog.Portal` + `data-mercur-seller-portal` + `.ms-modal` (`z-[60]`) | PASS (`390px` clean, opaque, Escape closes) |
| **Admin** | `admin-core/ui/{dropdown-menu,dialog,alert-dialog,sheet,select,tooltip}.tsx` | Radix Portals + `data-orbyn-admin-portal` (`--popover`, `--radius: 0.65rem`) | PASS (`adminDropdown` opaque `lab(100 0 0)`, `verify-admin-hardening 7/7`, `qa:admin:e2e 16/16`) |
| **Storefront / Buyer** | `enterprise/AccessibleDialog.tsx`, `commerce/ImageLightbox.tsx`, Mega Menu | `createPortal` + Warm Ivory / Dark tokens (isolated from Admin/Seller via `:not([data-orbyn-admin-theme]):not([data-mercur-seller-theme])`) | PASS (`qa:storefront:e2e 6/6`, `qa:buyer:e2e 7/7`, zero bleed) |

---

## 3. Local Visual & Log Artifact Paths (Ignored in Git per Zero-Secret Hygiene)

- **BEFORE baseline:** `.local/continuous-v3/ui-hardening/before/computed-styles.json` + `.local/continuous-v3/ui-hardening/before/visual/*.png` (13 captures)
- **AFTER final:** `.local/continuous-v3/ui-hardening/after/computed-styles.json` + `.local/continuous-v3/ui-hardening/after/visual/*.png` (13 captures)
- **Regression reports:** `.local/continuous-v3/phase-01..07/*-report.json`, `.local/continuous-v3/stabilization/stabilization-qa-report.json`, `.local/admin-console-v2/phase-04..05/**/qa-report.json`
- **Upstream Mercur parity note:** Upstream `01-mercur@fd2167a1` (`packages/vendor`) is a Vite + MedusaJS app requiring a live Medusa backend to execute interactively, so side-by-side live upstream screenshots are not run in this environment; exact source-tree provenance is verified via `qa:source-map:audit` (`75/75 PASS`) and intentional CoVie brand refinements (`#047857` accent, `#F6F7F6` canvas, `#E5EFEA` active nav, `Plus Jakarta Sans`, Vietnamese labels) are explicitly documented in `docs/continuous-v3/SOURCE_MAP.csv`.
