# Backend & API Contract Changes Ledger

## 1. `GET /api/v1/admin/analytics/overview?days=7|30|90` (Additive, ADMIN-only)

- **Proven Gap:** Baseline `apps/web/features/admin/admin-dashboard.tsx` rendered fabricated client-side datasets (`getTimeSeriesData`, `getChannelBreakdown`, `getSampleTransactions`, `getKpiMetrics` fallback values) because no real admin analytics overview endpoint existed in `apps/api`.
- **Contract Added:**
  - Controller: `vn.covie.admin.api.AdminAnalyticsController` (`GET /api/v1/admin/analytics/overview`)
  - Service: `vn.covie.admin.application.AdminAnalyticsService`
  - DTO: `vn.covie.admin.api.dto.AdminAnalyticsOverviewResponse` (`@JsonInclude(JsonInclude.Include.ALWAYS)` so explicitly nullable fields `profitVnd`, `trafficVisits`, `*DeltaPct` serialize as JSON `null` rather than being omitted).
- **Authorization & Headers:** Enforces `AdminAccessPolicy.requireAdmin()` server-side; returns `Cache-Control: private, no-store`. Rejects unauthenticated requests (`401`), non-admin users (`403`), and unsupported `days` outside `{7, 30, 90}` (`422`).
- **Metric Semantics & Honesty:**
  - Timezone display buckets use `Asia/Ho_Chi_Minh` over UTC `Instant` `[from, toExclusive)`.
  - `gmvVnd` sums `coalesce(total_amount, known_total)` for non-canceled/non-rejected/non-expired orders; explicitly separated from `platformBillingRevenueVnd` (`billing_invoices.status = 'PAID'`).
  - `ordersDeltaPct`, `gmvDeltaPct`, `platformBillingRevenueDeltaPct` return `null` when previous period is `0` (never `Infinity`).
  - `profitVnd` and `trafficVisits` explicitly return `null` (no cost/telemetry source exists; never fabricated `0`).
  - `recentOrders` returns bounded latest 10 rows without buyer PII.
- **OpenAPI & Client Sync (Zero Contract Drift):**
  - Contract assertions added to `apps/api/src/test/java/vn/covie/openapi/OpenApiExportTest.java` (6/6 PASS).
  - Canonical OpenAPI spec exported via `OpenApiExportTest` -> `packages/api-client/openapi/openapi.json`.
  - Generated client regenerated via `pnpm api-client:generate` -> `packages/api-client/src/generated/schema.ts` and validated with `pnpm api-client:check` (`tsc --noEmit` exit 0).
  - `apps/web/features/admin/admin-analytics-api.ts` consumes generated `components["schemas"]["AdminAnalyticsOverviewResponse"]` directly (zero hand-duplicated DTO drift).
- **Database Migration Required:** **None** (100% read-only SQL over existing tables; zero destructive changes; instant rollback by reverting additive controller/service).
- **Backward Compatibility:** 100% additive; zero existing endpoints, DTOs, state machines, or migrations modified.

## 2. Isolated Local Environment Configuration (Orvetrio Port 6379 Coexistence)

- **Constraint:** External `orvetrio-redis` holds `127.0.0.1:6379`; Orvetrio containers, volumes, and data must remain untouched.
- **Change:** Updated `infra/compose/compose.local.yml`, `.env.example`, `.env.local`, and `scripts/dev.ps1` to bind CoVie's local Redis container (`compose-redis-1`) to `127.0.0.1:${COVIE_REDIS_PORT:-6380}:6379` (`REDIS_URL=redis://localhost:6380`).
- **Verification:** `compose-postgres-1` (`5433`), `compose-redis-1` (`6380`), `compose-minio-1` (`9000/9001`), CoVie API (`8081`), and CoVie Web (`3000`) run concurrently with zero interference to Orvetrio; 12/12 opt-in Redis SSR refresh tests (`tests/auth/ssr-refresh-redis.test.ts`) PASS against `redis://localhost:6380/15`.
