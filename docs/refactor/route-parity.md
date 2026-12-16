# CoVie Route Parity Matrix (Baseline → Design System 2.0)

Baseline verified on `codex/acceptance-receipt-20261021` (HEAD `d741a292fccd1d0585b6d55888603c4612e625d7` + working tree snapshot). Total baseline App Router route files: **76** (`page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`, `route.ts`). **All 66 built Next.js App Router endpoints preserved with 100% route parity; zero baseline routes removed.**

## Public & Buyer Routes
| Route | Role / Scope | Donor UI Primary / Secondary | Status |
|---|---|---|---|
| `/` | Public / Buyer | GoCart (`HomeHeroBento`) + Nimara (Cards/Editorial) + CoVie Ads/Discovery | PASS |
| `/explore`, `/search` | Public / Buyer | GoCart + Nimara (Responsive filters, URL cursor, Map/Location) | PASS |
| `/items/[itemId]` | Public / Buyer | Nimara (Breadcrumbs, Keyboard Gallery/Fallback, Sticky Summary) + CoVie Real Social/Need | PASS |
| `/merchants/[merchantId]` | Public / Buyer | GoCart + Nimara + CoVie public-only merchant profile | PASS |
| `/cart`, `/cart/[cartId]` | Buyer | GoCart + Nimara + CoVie multi-merchant grouped cart | PASS |
| `/checkout`, `/checkout/success/[orderId]` | Buyer | GoCart summary + CoVie authoritative preview/commit idempotency | PASS |
| `/orders`, `/orders/[orderId]`, `/orders/[orderId]/review` | Buyer | CoVie + Shared DS 2.0 (Timeline, allowed actions, review) | PASS |
| `/needs`, `/needs/new`, `/needs/[needId]` | Buyer | CoVie + Shared DS 2.0 (Need state machine & sourced checkout) | PASS |
| `/me`, `/me/addresses`, `/me/addresses/new`, `/me/addresses/[addressId]` | Buyer | Shared DS 2.0 (Profile, geocoded address CRUD) | PASS |
| `/me/activity`, `/me/notifications`, `/me/reputation`, `/me/security/sessions` | Buyer | Shared DS 2.0 | PASS |
| `/login`, `/register`, `/reset-password`, `/onboarding/password`, `/api/v1/auth/ssr-refresh` | Auth | Shared DS 2.0 (Preserving CSRF/cookies/Google auth + QueryClient cache clear) | PASS |

## Seller Center Routes (`/seller` & `/seller/[merchantId]/*`)
| Route | Scope | Donor UI Primary / Secondary | Status |
|---|---|---|---|
| `/seller`, `/seller/billing/return` | Seller | Mercur (Store select/onboarding) + CoVie payOS return | PASS |
| `/seller/[merchantId]` | Merchant Member | Mercur (Shell + Operational Dashboard + Ctrl+K) + OrbynAdmin KPI | PASS |
| `/seller/[merchantId]/catalog`, `/catalog/new`, `/catalog/[itemId]` | Merchant Member | Mercur (Dual Grid/TanStack DataTable + Status Filter + DisplayId) + CoVie readiness | PASS |
| `/seller/[merchantId]/inventory` | Merchant Member | Mercur + CoVie location-scoped stock & reservations | PASS |
| `/seller/[merchantId]/orders`, `/orders/[orderId]` | Merchant Member | Mercur + CoVie allowed actions | PASS |
| `/seller/[merchantId]/locations`, `/locations/new`, `/locations/[locationId]`, `/contacts`, `/delivery`, `/minimum-order`, `/shipping` | Merchant Member | Mercur + CoVie PostGIS coverage/shipping | PASS |
| `/seller/[merchantId]/needs`, `/reputation`, `/notices`, `/ads`, `/billing`, `/settings` | Merchant Member | Mercur + Shared DS 2.0 (Preserving payOS/Ads/Need/SSE + merchant-switch cache reset) | PASS |

## Admin Center Routes (`/admin/*`)
| Route | Scope | Donor UI Primary / Secondary | Status |
|---|---|---|---|
| `/admin` | ADMIN | OrbynAdmin (StatCard + Lazy Recharts Area/Bar + DataTable + Safe CSV) + Real `GET /api/v1/admin/analytics/overview` | PASS |
| `/admin/orders`, `/admin/orders/[orderId]/history` | ADMIN | OrbynAdmin + Mercur (Server-side DataTable + Timeline) | PASS |
| `/admin/users`, `/admin/merchants`, `/admin/shops`, `/admin/listings`, `/admin/categories`, `/admin/zones` | ADMIN | OrbynAdmin + Mercur + Kiranism Shell/Drawer/Modal | PASS |
| `/admin/moderation`, `/admin/moderation/[caseId]`, `/admin/reports`, `/admin/needs` | ADMIN | Mercur + Shared DS 2.0 (Audit reason + case resolution) | PASS |
| `/admin/ads`, `/admin/billing`, `/admin/audit`, `/admin/settings` | ADMIN | OrbynAdmin + CoVie Finance/Reconciliation/ETag settings | PASS |
