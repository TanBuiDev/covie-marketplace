# Kế hoạch Loại bỏ An toàn `apps/web` Legacy (Chưa xóa)

**Ngày rà soát:** 2026-12-17  
**Trạng thái hiện tại:** `apps/web` (`@covie/web`, cổng `:3000`) được **GIỮ NGUYÊN 100%**, chưa xóa hoặc vô hiệu hóa bất kỳ file nào. `apps/web-mercur` (`:3001`) đã đạt tương đương giao diện/nghiệp vụ cho Storefront, Buyer Center, Seller Center (23 route) và Admin Console V2 (24 route), nhưng hạ tầng CI/CD, Docker, OAuth và Playwright harness vẫn đang tham chiếu `apps/web`.

---

## 1. Kiểm kê các điểm phụ thuộc thực tế vào `apps/web` trong repository

| Nhóm phụ thuộc | File / Vị trí thực tế | Lý do không thể xóa `apps/web` ngay |
|---|---|---|
| **Docker & Release CI** | `.github/workflows/release.yml` (L89), `infra/scripts/verify-production-artifacts.sh` (L9, L56), `infra/scripts/verify-web-image.sh` (L17), `infra/scripts/security-scan.sh` (L65) | Pipeline build image production đang dùng `apps/web/Dockerfile` (`output: "standalone"`, `USER 10001:10001`); `apps/web-mercur` chưa có `Dockerfile` standalone tương đương. |
| **Playwright & Staging E2E Harness** | `apps/web/package.json` (`@playwright/test`), `infra/scripts/run-staging-rehearsal.sh` (L24), `infra/scripts/run-social-phase4-staging.sh` (L69), `apps/web/e2e/` | Các script QA trong `apps/web-mercur/scripts/qa/*.mjs` hiện resolve `@playwright/test` qua fallback từ `apps/web/package.json`; bộ test staging (`staging-p0.spec.ts`, `social-phase4.staging.spec.ts`) vẫn nằm ở `apps/web/e2e/`. |
| **OAuth Redirect & Dev Launcher** | `.github/workflows/ci.yml` (L19), `.github/workflows/release.yml` (L32), `scripts/dev.ps1` (L514–657), `scripts/stop-dev.ps1` (L72, L104) | `pnpm dev` mặc định chạy `web:dev` trên `localhost:3000`; Google OAuth Local Client cũng đang đăng ký `http://localhost:3000/api/v1/auth/google/callback/google`. |
| **Workspace & Scripts gốc** | `package.json` (L16–20: `web:dev/lint/typecheck/test/build`), `pnpm-workspace.yaml` (L2), `scripts/audit-backend-contracts.mjs`, `scripts/audit-buttons.mjs`, `scripts/audit-inputs.mjs` | Các lệnh gốc và script kiểm toán vẫn trỏ cứng `apps/web`. |
| **Vitest Unit Tests & Figma V1 Baseline** | `apps/web/src/**/__tests__` / `*.test.tsx` (Vitest) | `apps/web` vẫn giữ bộ unit test Vitest và tham chiếu 37 đơn vị Figma V1 đóng băng. |

---

## 2. So sánh bao phủ route trước khi cắt chuyển

| Khu vực | `apps/web` Legacy (`:3000`) | `apps/web-mercur` Unified (`:3001`) | Trạng thái chuyển đổi |
|---|---|---|---|
| **Storefront & Public** | `/`, `/categories`, `/items/[itemId]`, `/merchants/[merchantId]`, `/cart`, `/checkout`, `/policies/*`, `/partner`, auth | Đầy đủ route + redirect `/items/[itemId] → /products/[id]`, `/merchants/[merchantId] → /sellers/[id]` + `robots.ts` + `sitemap.ts` + SEO canonical động | **Đạt tương đương + mở rộng** |
| **Buyer Center** | `/me`, `/me/addresses`, `/me/notifications`, `/me/reputation`, `/me/security/sessions`, `/orders`, `/orders/[id]`, `/orders/[id]/review`, `/needs`, `/needs/new`, `/needs/[id]` | Đầy đủ route trong `(storefront)/` với `BuyerAccountShell` + các redirect `/me`, `/needs/new`, `/orders/[id]/review` | **Đạt tương đương** |
| **Seller Center** | `/seller/[merchantId]/*` (orders, catalog, inventory, locations, contacts, delivery, minimum-order, shipping, needs, ads, billing, billing/return, notices, reputation, settings) | 23 route trên Mercur Vendor Core (`/seller/*`) + adapter redirect `/seller/[merchantId]/[[...slug]]` bảo toàn `?merchantId=` | **Đạt tương đương + mở rộng (`analytics`, `support`, `promotions`, `team`)** |
| **Admin Console** | 17 route Admin V1 | 24 route OrbynAdmin Core (Phase 01–05 `OWNER_APPROVED` dev + Phase 01 Hardening) | **Vượt chuẩn legacy** |
| **Staging & Unit Test Harness** | Vitest + Playwright `staging-p0.spec.ts` + `Dockerfile` | Có 10 QA scripts Playwright (`qa:admin:*`, `qa:seller:*`, `qa:buyer:e2e`, `qa:storefront:e2e`, `qa:cross-role:e2e`), chưa chuyển `Dockerfile` & `staging-p0.spec.ts` | **Cần hoàn tất ở Bước 1–2 bên dưới trước khi xóa** |

---

## 3. Lộ trình 5 bước loại bỏ an toàn (chỉ thực hiện khi Chủ dự án phê duyệt riêng)

1. **Bước 1 — Độc lập hóa `apps/web-mercur` cho CI/CD & Docker:**
   - Thêm `@playwright/test` trực tiếp vào `devDependencies` của `apps/web-mercur/package.json` (bỏ fallback sang `apps/web/package.json`).
   - Cấu hình `output: "standalone"` trong `apps/web-mercur/next.config.ts` và tạo `apps/web-mercur/Dockerfile` (non-root `USER 10001:10001`, không chứa `.git`/`.env`/source thừa).
   - Port `staging-p0.spec.ts` (và khi Social V2 được duyệt thì `social-phase4.staging.spec.ts`) sang `apps/web-mercur/e2e/`.
2. **Bước 2 — Cắt chuyển cấu hình cổng & pipeline:**
   - Cập nhật `scripts/dev.ps1`, `scripts/stop-dev.ps1`, root `package.json` (`web:dev/build/lint/typecheck`), `.github/workflows/ci.yml`, `.github/workflows/release.yml`, `infra/scripts/verify-*.sh`, `infra/scripts/security-scan.sh`, và `infra/scripts/run-staging-rehearsal.sh` sang `apps/web-mercur` (chạy trên cổng `3000` khi cắt chuyển để khớp Google OAuth Redirect URI, hoặc bổ sung thêm `:3001` trong Google Cloud Console).
3. **Bước 3 — Chạy song song & đóng băng (Freeze Window):**
   - Chạy toàn bộ GitHub Actions CI + Docker image verification (`verify-web-image.sh`, `verify-production-artifacts.sh`) + full QA suite với `apps/web` bị loại khỏi workspace build nhưng vẫn còn nguyên trong git.
4. **Bước 4 — Lưu trữ thẻ tag trước khi xóa:**
   - Tạo git tag bảo toàn lịch sử (ví dụ `archive/legacy-web-v1-final`) ngay trước commit gỡ bỏ để có thể tra cứu hoặc khôi phục Figma V1 bất kỳ lúc nào.
5. **Bước 5 — Gỡ bỏ sạch trong 1 atomic commit riêng:**
   - Xóa `apps/web/`, xóa entry `"apps/web"` trong `pnpm-workspace.yaml`, cập nhật `pnpm-lock.yaml`, chạy `gitleaks --staged`, `pnpm install --frozen-lockfile`, toàn bộ build + QA regression rồi mới push sau khi Chủ dự án duyệt.
