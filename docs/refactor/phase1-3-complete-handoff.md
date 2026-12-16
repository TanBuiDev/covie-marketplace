# CoVie · Báo cáo nghiệm thu & bàn giao hoàn chỉnh UI/UX (Đợt 1–3)

- **Ứng dụng:** `apps/web-mercur` (Next.js 16.4.5 Turbopack, production build trên `http://localhost:3001`)
- **Backend API:** CoVie Spring Boot (`http://localhost:8081`, proxy same-origin `/api/v1/*`)
- **Nhánh:** `refactor/mercur-first-ui`
- **Mốc nghiệm thu:** 16/12/2026

---

## 1. Tóm tắt thay đổi chính qua cả 3 đợt

### Đợt 1 — Nhận diện CoVie, Trang chủ, Điều hướng & Khám phá khu vực
- Áp dụng bộ nhận diện thương hiệu đã duyệt trong `docs/CoVie-brand-foundation-spec-v1.1.md`: Logo khóa **L1 Market Pin** (`#059669`), nút chính **Emerald 700** (`#047857`, tương phản 5.48:1 WCAG AA với chữ trắng), bề mặt trắng/slate trung tính, font **Inter** đủ dấu tiếng Việt (`400/500/600/700`, `tabular-nums`), loại bỏ hoàn toàn màu tím cũ `#4F46E5`.
- Giữ nguyên tỷ lệ đối chiếu từ Mercur Enterprise (`1920px`: `H1` `36px` căn mép trái `232px`, ô tìm kiếm `520px`, thanh danh mục `41px`, mega menu 2 pha dùng chung 1 vỏ panel DOM, `clip-path` 380ms vào / `opacity` 150ms ra).
- Ảnh Hero mới `public/studio/hero-marketplace-emerald.jpg` chuyển sắc xanh ngọc CoVie → ánh nắng vàng ấm (không còn dải tím); ảnh danh mục `public/studio/cat-rice-grains.jpg` đúng chủ đề Gạo & Ngũ cốc sạch.
- Kết nối địa bàn thật (`src/lib/covie-areas.ts`, `src/lib/covie-server-area.ts`) đồng bộ cookie `covie_area` từ SSR đến Client, tìm kiếm tiếng Việt trực tiếp có IME guard & AbortController (`page.items`), lọc → chi tiết → Back giữ bộ lọc và vị trí cuộn.

### Đợt 2 — Hành trình giao dịch hoàn chỉnh
- Bổ sung primitive thương mại thích ứng từ Resource Kit (Stackzero Labs Commerce UI, giấy phép MIT ghi rõ trong `apps/web-mercur/THIRD_PARTY_LICENSES.md`): `QuantityInput` (kẹp tồn kho, vùng chạm ≥44px) và `ImageLightbox` (phóng to ảnh + trả focus khi bấm Escape).
- Hoàn thiện PDP cho cả 3 loại nghiệp vụ: Hàng hóa (biến thể, tồn theo chi nhánh, giỏ hàng), Dịch vụ (chọn ngày & khung giờ mong muốn kèm thông báo xác nhận lịch qua đơn hàng), Đồ thanh lý (tình trạng, điểm nhận, còn hàng/đã bán).
- Tự động đính kèm `Idempotency-Key` trong `clientApi` và gán khóa cố định theo `checkoutToken` khi `POST /api/v1/checkouts/commit`; thêm trang xác nhận `/checkout/success/[orderId]` idempotent khi reload; hoàn thiện `/orders/[id]` (timeline, hành động theo `allowedActions`, form đánh giá đơn hoàn tất) và `/account` (sổ địa chỉ CRUD + phiên đăng nhập).

### Đợt 3 — Toàn bộ route còn lại & Workspace theo vai trò (Buyer / Seller / Admin)
- Xây dựng khung `WorkspaceShell` (responsive sidebar, nhãn vai trò không xuống dòng/không cắt chữ) theo mẫu OrbynAdmin/Kiranism đồng nhất token CoVie:
  - **Seller (`/seller`):** Tổng quan KPI thật (`orders`, `needs`, `catalog-items`, `locations`), Đơn hàng, Nhu cầu & Gửi báo giá (`/seller/needs` đồng bộ DTO `MerchantNeedMatchResponse` & `NeedEligibleItemResponse`), Danh mục, Tồn kho, Chi nhánh, Gói dịch vụ.
  - **Admin (`/admin`):** Chặn `403` cho người dùng không có vai trò `ADMIN`; Tổng quan KPI & GMV (`AdminAnalyticsOverviewResponse`), Kiểm duyệt (`/admin/moderation` đọc `Page.content`), Người dùng, Cửa hàng, Đơn hàng, Danh mục, Địa bàn, Nhật ký hệ thống.
  - **Buyer Needs (`/needs`, `/needs/[id]`):** Đăng nhu cầu, xem báo giá từ người bán (`NeedResponseResponse`), nút `"Đặt theo báo giá"` dẫn thẳng vào `/checkout?needRequestId=...&needResponseItemId=...`.
  - **Khác:** `/register` (trạng thái Google OAuth từ backend), `/partner`, `/policies/*`.

---

## 2. Kết quả kiểm thử & Build

- `pnpm typecheck` (`tsc --noEmit`): **PASS (0 lỗi)**
- `pnpm lint` (`eslint .`): **PASS (0 lỗi, 0 cảnh báo)**
- `pnpm build` (`next build`): **PASS (34/34 route)**
- Bộ kiểm thử E2E trực tiếp trên `http://localhost:3001` kết nối API `http://localhost:8081`: **15/15 PASS, 0 lỗi trang, 0 lỗi console**:
  1. `Ref.MercurSideBySideCaptured`: PASS
  2. `Phase1.CoVieBrandIdentityAndGeometry`: PASS (`logoText="CoVie"`, `h1Left=232`, `h1Size="36px"`, `Inter`, `searchW=520`)
  3. `Phase1.MegaMenuFourActions`: PASS (`sameShellAndOpen=true`, `closingState="closing"`, `escOk=true`)
  4. `Phase1.AreaSwitchVietnameseComboboxAndFilterBack`: PASS (`areaSwitched=true`, `comboboxMatched=true`, `backPreserved=true`)
  5. `Phase2.ServiceScheduleAndResalePdp`: PASS
  6. `Phase3.RBACBuyerBlockedFromAdmin`: PASS (`blocked=true`)
  7. `Phase2.CheckoutCommitRefreshIdempotencyAndOrderDetailCancel`: PASS (`has170k=true`, `canCancel=true`, `finalOrderStatus="CANCELLED_BEFORE_CONFIRMATION"`)
  8. `Phase3.CrossRoleNeedToSellerQuoteToBuyerView`: PASS (`sellerSawNeed=true`, `quoteSent=true`, `buyerSawSellerQuote=true`)
  9. `Phase3.AdminWorkspaceAllRoutesLive`: PASS (`adminHasOverview=true`, `adminModCount=2`)
  10. `Matrix.Responsive.390px`: PASS (`overflow=false`)
  11. `Matrix.Responsive.768px`: PASS (`overflow=false`)
  12. `Matrix.Responsive.1280px`: PASS (`overflow=false`)
  13. `Matrix.Responsive.1920px`: PASS (`overflow=false`)
  14. `Matrix.Zoom200AndReducedMotion`: PASS (`overflow=false`, `dur="1e-05s"`)
  15. `Global.ZeroPageAndConsoleErrors`: PASS (`pageErrs=0`, `consoleErrs=0`)

---

## 3. Ảnh đối chiếu & Clip tốc độ thực (trong repo)

### Ảnh đối chiếu Mercur Enterprise vs CoVie (`1920×1080`)
- Mercur Home: `docs/refactor/evidence/phase1-3/mercur-home-1920.png`
- CoVie Home: `docs/refactor/evidence/phase1-3/covie-home-1920.png`
- Mercur Mega Menu: `docs/refactor/evidence/phase1-3/mercur-megamenu-1920.png`
- CoVie Mega Menu: `docs/refactor/evidence/phase1-3/covie-megamenu-1920.png`

### Ảnh Mobile (`390×844`) & Workspace theo vai trò (`1280×800`)
- Mobile Home: `docs/refactor/evidence/phase1-3/covie-mobile-home-390.png`
- Mobile Drawer & Accordion: `docs/refactor/evidence/phase1-3/covie-mobile-accordion-390.png`
- Kênh người bán (`/seller`): `docs/refactor/evidence/phase1-3/covie-seller-1280.png`
- Quản trị hệ thống (`/admin`): `docs/refactor/evidence/phase1-3/covie-admin-1280.png`

### Clip tốc độ thực (`.webm`)
- Đổi nhóm Mega Menu + đi chéo + rời/mở ngược + Escape: `docs/refactor/evidence/phase1-3/clip1-megamenu-groups.webm`
- Đổi địa bàn + tìm kiếm tiếng Việt + lọc → chi tiết → Back: `docs/refactor/evidence/phase1-3/clip2-filter-pdp-back.webm`
- Cập nhật giỏ + checkout + reload xác nhận + hủy đơn: `docs/refactor/evidence/phase1-3/clip3-cart-checkout-order.webm`

---

## 4. Giới hạn hiện tại từ backend (ghi nhận minh bạch)
- **Khóa lịch khung giờ dịch vụ thời gian thực:** Backend CoVie hiện chưa có endpoint riêng để khóa slot theo giờ; PDP dịch vụ thu thập khung giờ dự kiến và hiển thị rõ quy trình xác nhận lịch qua đơn hàng.
- **Thanh toán cổng thật (PayOS):** Không kích hoạt giao dịch tiền thật; nghiệm thu sử dụng phương thức `COD` trên môi trường cục bộ.
- **Google OAuth thực tế:** `/register` đọc đúng trạng thái `/api/v1/auth/google/status`; không chạy đăng nhập OAuth bên ngoài trong trình duyệt headless.
