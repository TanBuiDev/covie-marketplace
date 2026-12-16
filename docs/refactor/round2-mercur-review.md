# CoVie · Vòng 2 — Báo cáo Tinh chỉnh Thiết kế & Tương tác Storefront (`apps/web-mercur`)

- **Ứng dụng:** `apps/web-mercur` (Next.js `16.4.5` Turbopack, cổng `http://localhost:3001`, bản production `next start`)
- **Backend API thật:** `apps/api` (`http://localhost:8081`, Spring Boot + PostgreSQL/PostGIS `5433` + Redis `6380` + MinIO)
- **Mẫu đối chiếu:** `https://enterprise.mercurjs.com/`
- **Kết quả kiểm thử tổng thể:** **10/10 Vòng 2 PASS** + **24/24 Vòng 1 hồi quy & giao dịch PASS** (`0` page errors, `0` console errors), `tsc --noEmit` PASS, `eslint .` PASS (0 lỗi, 0 cảnh báo), `next build` PASS (`typescript.ignoreBuildErrors: false`).

---

## 1. Vị trí mã nguồn thật & Kiến trúc Mega Menu 2 pha (P0)

### Đường dẫn mã nguồn liên quan
- **Header, Nav 41px, Mega Menu 2 pha & Mobile Accordion:** `apps/web-mercur/src/components/enterprise/EnterpriseHeader.tsx`
- **CSS Transitions (`clip-path` 380ms / `opacity` 150ms), Tokens màu, Reduced Motion:** `apps/web-mercur/src/app/globals.css`
- **Font chữ tiếng Việt (`Be Vietnam Pro` 400/500/600/700):** `apps/web-mercur/src/app/layout.tsx`
- **Ánh xạ hình ảnh theo slug & nhãn rút gọn thanh nav:** `apps/web-mercur/src/lib/covie-api.ts` (`resolveCategoryVisual`, `getShortCategoryNavLabel`)
- **Trang chủ, Rail danh mục, Card sản phẩm, PDP, Drawer:**
  - `apps/web-mercur/src/app/page.tsx`
  - `apps/web-mercur/src/components/enterprise/CategoryCarousel.tsx`
  - `apps/web-mercur/src/components/enterprise/EnterpriseProductCard.tsx`
  - `apps/web-mercur/src/components/enterprise/ProductDetailClient.tsx`
  - `apps/web-mercur/src/components/enterprise/CatalogListingClient.tsx`
  - `apps/web-mercur/src/components/enterprise/AccessibleDialog.tsx`
- **Đồng bộ khoảng cách WGS-84 (PostGIS vs CatalogDetailService):** `apps/api/src/main/java/vn/covie/catalog/application/CatalogDetailService.java`
- **Làm sạch mô tả fixture:** `scripts/seed-ui-fixture.ps1`

### Chi tiết xử lý 4 thao tác P0 Mega Menu (`EnterpriseHeader.tsx` + `globals.css`)
1. **Từ nav vào nhóm (Open reveal):**
   - Khởi tạo ở pha `data-state="opening"` (`clip-path: inset(0 0 100% 0); opacity: 1`) rồi chuyển sang `data-state="open"` (`clip-path: inset(0 0 0% 0)`) qua `clip-path 380ms cubic-bezier(0.32, 0.72, 0, 1)`.
   - Nền panel trắng đặc (`rgb(255, 255, 255)`) ngay từ khung hình đầu; không xuyên hero qua chữ.
   - Thẻ con mở mới đi vào bằng `opacity` + `translateY(5px -> 0)` với stagger `30ms/thẻ`, giới hạn trần `120ms`.
2. **Đổi nhóm A → B → C → B:**
   - **Một vỏ panel duy nhất xuyên suốt** (không gắn `key` lên `[data-testid="enterprise-mega-menu"]` — kiểm chứng `sameShell === true`).
   - Đổi `activeCatId` ngay lập tức, hủy timer cũ; nội dung bên trong cross-fade `150ms` (`covie-megamenu-content-swap`) kèm wrapper đo chiều cao động (`ResizeObserver` + `overflow-hidden transition-[height] duration-150`).
3. **Đi chéo từ trigger vào thẻ thứ 3:**
   - Trigger bar và Mega Menu panel nằm chung `<nav>` (`onMouseLeave` đặt grace timer `120ms`, vào lại `<nav>` hoặc panel hủy ngay timer).
   - Backdrop đặt **bên ngoài `<nav>`** (`z-30`, sibling ngay sau `</nav>`), không chặn các link nav cùng hàng khi quét ngang và luôn kích hoạt `nav.onMouseLeave` nhất quán khi rời khỏi vùng menu.
4. **Rời vùng, đóng 2 pha & đảo chiều giữa chừng + Escape:**
   - Khi hết `120ms` grace window, panel chuyển `data-state="closing"` (`opacity: 0` trong `150ms ease-out`, lập tức bật `pointer-events: none`, `inert`, `aria-hidden="true"` để không chắn hero), rồi mới tháo node sau `155ms`.
   - Rê chuột lại vào trigger/panel trong lúc `closing` hủy `unmountTimerRef` và đảo chiều về `open` ngay mà không lóe khung trắng.
   - Nhấn `Escape` đóng tức thì và trả focus về đúng link trigger đang mở (`focusedTrigger: true`).
   - Với `prefers-reduced-motion: reduce`, toàn bộ duration/delay rút về `0.01ms` / `0ms`.
   - Trên mobile (`390px`), `AccessibleDialog` drawer dùng **accordion** với nút chevron chạm `44×44 px` (`aria-expanded`, `aria-label="Mở danh mục con ..."`).

---

## 2. Số liệu đo đạc thực tế trên Chrome (Production `localhost:3001`)

| Thành phần | Trước (Vòng 1) | Sau (Vòng 2 — đo thực tế) | Mercur đối chiếu |
|---|---|---|---|
| Hero H1 (`1920px`) | `h1Left=232`, `576px`, `36/38.88px` | **`h1Left=232`, `576px`, `36/38.88px`** | Trùng khớp |
| Font stack | `Plus Jakarta Sans` | **`Be Vietnam Pro`** (`400/500/600/700`, đủ dấu tiếng Việt & `₫`) | `Figtree` thiếu subset `vietnamese` (xem ảnh kiểm chứng bên dưới) |
| Search Input | `560px`, `16/24px` | **`520px`, `16/24px`**, nút tìm `44×44px`, nền `#EDEFF3` | `520px`, `16/24px` |
| Thanh danh mục | `48px`, nhãn dài có dấu `&` | **`42px` (`h-[41px]` + 1px border)**, 8 nhãn gọn (`Tất cả`, `Ẩm thực`, `Nông sản`, `Đồ uống`, `Gia dụng`, `Thời trang`, `Dịch vụ`, `Đồ thanh lý`), `wrapped=false` tại `1024/1280/1920px` | `41px` |
| Mega Menu Panel | `336px` cao, thẻ `278px`, có padding `10px` | **`295px` cao**, thẻ **`226px`** (`1920px` 6 cột, `1280px` `227px` 5 cột, `1024px` `225px` 4 cột), ảnh `4:3` tràn khung **`padding: 0px`** | `305px`, `226px`, ảnh tràn khung |
| Tiêu đề Panel | `"Danh mục con"` | **Tên nhóm cha đầy đủ** (VD: `Ẩm thực & Món ngon`, `Đồ uống & Giải khát`) + `"Xem tất cả"` cùng hàng | Tên nhóm cha + Xem tất cả |
| Hình ảnh nhóm con | 3 mục Ẩm thực dùng trùng `/studio/item-produce.png` | **100% tách biệt theo từng slug** (7 ảnh studio 4:3 mới sinh + fallback icon ngữ nghĩa cho slug chưa có ảnh riêng) | Mỗi nhóm con có ảnh riêng |
| Vùng chạm (Touch) | `40×40px` / `36×36px` | **`44×44px`** cho menu mobile, tìm kiếm, giỏ hàng, đóng drawer, nút accordion, nút cuộn rail | ≥ `44×44px` |
| Bảng màu | `#111827`, `#6B7280`, `#F1F3F6` | **`#191A20`**, **`#545862`**, **`#EDEFF3`**, **`#E3E5EA`**, tím `#4F46E5` cho focus/selected, vàng `#F5A600` cho CTA giao dịch | Đạt tương phản ≥ 4.5:1 |

### Kiểm chứng Font tiếng Việt (`Figtree` vs `Be Vietnam Pro`)
- Kiểm tra trực tiếp trong Chrome với fallback `serif` cho thấy **`Figtree` không có subset `vietnamese`** trên Google Fonts (`subsets: ["latin", "latin-ext"]`), khiến các ký tự `ả, ẩ, ị, ụ, ậ, ự, ồ, ố, ầ, ơ, ư, ₫` rơi về font hệ thống (serif).
- **`Be Vietnam Pro`** hỗ trợ 100% glyph tiếng Việt và ký hiệu `₫` ở đầy đủ trọng lượng `400/500/600/700`, giữ tỷ lệ chữ gọn, nhịp nét gần `Figtree` hơn `Plus Jakarta Sans`.

---

## 3. Bằng chứng trực quan (Ảnh chụp thực tế từ bản Production)

| Kiểm chứng | Ảnh |
|---|---|
| So sánh glyph tiếng Việt (`Figtree` lỗi fallback vs `Be Vietnam Pro`) | ![Font Comparison](evidence/round2/font-vi-comparison.png) |
| Trang chủ `1920px` — header gọn, bỏ thanh thông báo, rail danh mục 100% ảnh riêng | ![Home 1920](evidence/round2/r2-00-home-1920.png) |
| Mega Menu `Ẩm thực & Món ngon` — `295px` cao, 3 thẻ `226px` tràn khung 4:3, 3 ảnh khác biệt | ![Mega Menu Food](evidence/round2/r2-01-megamenu-food.png) |
| Mega Menu `Đồ uống & Giải khát` — đổi nhóm giữ nguyên vỏ panel, 3 ảnh đồ uống riêng | ![Mega Menu Drinks](evidence/round2/r2-02-megamenu-drinks.png) |
| Màn hình `1024px` — nav 1 hàng không xuống dòng, panel tự chuyển 4 cột (`225px`/thẻ) | ![Panel 1024](evidence/round2/r2-panel-1024px.png) |
| Mobile `390px` — drawer với accordion danh mục con & vùng chạm `44×44px` | ![Mobile Accordion](evidence/round2/r2-03-mobile-accordion.png) |

---

## 4. Kết quả kiểm thử tự động

- **Build & Static Gates (`apps/web-mercur`):**
  - `pnpm typecheck` (`tsc --noEmit`): **EXIT 0**
  - `pnpm lint` (`eslint .`): **EXIT 0** (0 errors, 0 warnings)
  - `pnpm build` (`next build`, `typescript.ignoreBuildErrors: false`): **EXIT 0** (18/18 routes)
- **Round 2 Playwright Suite (`verify-round2-slice.mjs`):** **10/10 PASS**
  - `R2.Desktop1920HeaderHeroTypography`
  - `R2.P0.MegaMenuOpenAndGeometry`
  - `R2.P0.MegaMenuSweepPersistentShellAndDistinctImages`
  - `R2.P0.MegaMenuDiagonalMoveToCard3`
  - `R2.P0.MegaMenuTwoPhaseCloseReverseAndEscape`
  - `R2.EndToEndShowcaseSlice`
  - `R2.ResponsiveNavAndPanel.1024px`
  - `R2.ResponsiveNavAndPanel.1280px`
  - `R2.MobileTouchTargetsAndAccordion`
  - `R2.ZeroErrors`
- **Round 1 Regression & Transaction E2E Suite (`verify-audit-all.mjs`):** **24/24 PASS** (bao gồm luồng đăng nhập thật `ui.buyer.zero@covie.local`, giỏ hàng `150.000 ₫` / `170.000 ₫`, báo giá checkout `170.000 ₫`, khoảng cách `14.7 km` đồng nhất, `prefers-reduced-motion`, zoom 200%, và responsive `390/768/1440/1920px`).
