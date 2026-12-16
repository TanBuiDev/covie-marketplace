# CoVie · Báo cáo hoàn tất 6 mục sửa UI sau nghiệm thu + diễn đạt dịch vụ

- **Nhánh:** `refactor/mercur-first-ui`
- **Mốc đối chiếu trước khi sửa:** `a1d9402ffcb3cb24f785082a0c6b6c1f19d210bb` (sau commit bàn giao `2e4180eddae74ec83c26feb2598d66e1cf374e7b`)
- **Ứng dụng chạy thử:** `apps/web-mercur` (`http://localhost:3001`, bản production `next start`) kết nối API thật (`http://localhost:8081`)
- **Kiểm tra tĩnh & Build:** `pnpm typecheck` (`0` lỗi), `pnpm lint` (`0` lỗi, `0` cảnh báo), `pnpm build` (`34/34` route PASS)
- **Kiểm thử E2E trực tiếp sau thay đổi:** **11/11 PASS, 0 lỗi trang, 0 lỗi console**

---

## Tổng hợp 6 mục đã sửa + Rà soát diễn đạt dịch vụ

### Mục 1 — Sửa gợi ý mua cùng và tổng tiền mặc định trên PDP
- **Route kiểm tra:** `/products/66666666-6666-4666-8666-666666666661` (*Rau củ theo mùa*) → `/cart`
- **File đã sửa:** `apps/web-mercur/src/components/enterprise/ProductDetailClient.tsx`
- **Thay đổi:**
  - Gỡ bỏ hoàn toàn khối tích sẵn “Thường được mua cùng” (vốn tích sẵn cả *Kệ gỗ thanh lý* 320.000 ₫ khiến tổng mặc định thành 405.000 ₫ dù backend không có dữ liệu quan hệ co-purchase).
  - Thay bằng khối gợi ý độc lập **“Sản phẩm khác của cửa hàng”** (chỉ hiển thị các mặt hàng khác thuộc cùng shop) và loại trùng toàn bộ ID đã xuất hiện khỏi khối kế tiếp **“Có thể bạn cũng thích”** (`overlapCount = 0`).
- **Kết quả chạy thực tế:** Với giỏ thử trống (`ui.buyer.zero@covie.local`), mở *Rau củ theo mùa* (gói 1 kg, `85.000 ₫`) và bấm **Thêm vào giỏ** → giỏ hiển thị đúng **1 món, `85.000 ₫`**, không có *Kệ gỗ thanh lý*, không có `405.000 ₫`.
- **Ảnh bằng chứng:** `docs/refactor/evidence/review-fixes/item1-pdp-default-cart-85k.png`

### Mục 2 — Đưa CTA thực phẩm đến đúng phạm vi (không lẫn đồ thanh lý)
- **Route kiểm tra:** `/` → `/categories?type=PRODUCT&listingKind=STANDARD` → `/products/[id]` → Back; kiểm thêm `/categories?type=SERVICE` và `/categories?listingKind=RESALE`.
- **File đã sửa:** `apps/web-mercur/src/app/page.tsx`, `apps/web-mercur/src/app/categories/page.tsx`, `apps/web-mercur/src/lib/covie-api.ts`
- **Thay đổi:**
  - Tra dữ liệu taxonomy và catalog thật trên `http://localhost:8081/api/v1/catalog/items`: các mặt hàng thực phẩm hiện hành có `type=PRODUCT&listingKind=STANDARD` (4 món: *Rau củ theo mùa*, *Trái cây địa phương*, *Mật ong địa phương*, *Gạo hữu cơ*), tách biệt hoàn toàn với *Kệ gỗ thanh lý* (`listingKind=RESALE`).
  - Đổi CTA thẻ **“Thực phẩm tươi mỗi ngày”** tới `/categories?type=PRODUCT&listingKind=STANDARD`, đồng bộ tiêu đề **“Thực phẩm tươi mỗi ngày”**, bộ lọc chip, số kết quả (`4`) và lưới; đồng thời sửa ảnh dự phòng cho *Gạo hữu cơ* / *Mật ong địa phương* sang `/studio/cat-rice-grains.jpg`.
- **Kết quả chạy thực tế:** Bấm từ trang chủ → ra đúng 4 món thực phẩm (`hasKeGo = false`), mở 1 mặt hàng rồi Back → giữ nguyên URL `/categories?type=PRODUCT&listingKind=STANDARD`. Kiểm thêm CTA Dịch vụ (`2` kết quả) và Đồ thanh lý (`1` kết quả) đều đúng phạm vi.
- **Ảnh bằng chứng:** `docs/refactor/evidence/review-fixes/item2-food-cta-destination.png`

### Mục 3 — Chỉnh bố cục Hero theo kích thước màn hình (`390 / 768 / 1280 / 1920 px`)
- **Route kiểm tra:** `/` ở `390×844`, `768×1024`, `1280×800`, `1920×1080` + tìm kiếm mobile với `"rau"`.
- **File đã sửa:** `apps/web-mercur/src/app/page.tsx`
- **Thay đổi:**
  - **Desktop (`1280` & `1920 px`):** Đặt ảnh Hero phải bằng `object-contain object-right` sát mép full-height với mask chuyển mượt vào `.covie-hero-gradient` → trọn vẹn cả 4 vật thể (giỏ rau, ly cà phê sữa đá, kệ gỗ, hộp dụng cụ) không bị cắt trên/dưới, không có đường viền khung chữ nhật.
  - **Mobile (`390×844`):** Bỏ khung ảnh riêng cao `200px` phía dưới 2 CTA, thay bằng nền minh họa góc phải gọn nhẹ và dải tin cậy 2 cột gọn gàng.
- **Số đo trước / sau tại `390×844`:**
  - Chiều cao Hero: **`615 px` → `334 px`**
  - Vị trí bắt đầu tiêu đề “Khám phá theo danh mục”: **`953 px` (nằm ngoài màn hình đầu `844 px`) → `602 px` (hiển thị ngay cùng hàng thẻ danh mục đầu tiên trên màn hình đầu)**
  - `overflow: false` ở mọi kích thước; tìm kiếm mobile với `"rau"` chuyển sang `/categories?q=rau` và hiện đúng *Rau củ theo mùa*.
- **Ảnh bằng chứng:**
  - `docs/refactor/evidence/review-fixes/hero-desktop-1920.png`
  - `docs/refactor/evidence/review-fixes/hero-desktop-1280.png`
  - `docs/refactor/evidence/review-fixes/hero-tablet-768.png`
  - `docs/refactor/evidence/review-fixes/hero-mobile-390.png`

### Mục 4 — Việt hóa trạng thái đơn và giữ số tiền trên một dòng
- **Route kiểm tra:** `/admin` (`1280×800`) → bấm vào đơn gần đây → `/orders/[id]`; áp dụng đồng bộ trên `/admin/orders`, `/seller/orders`, `/orders`, `/checkout/success/[orderId]`.
- **File đã thêm/sửa:**
  - Thêm mới: `apps/web-mercur/src/lib/order-status.ts` (`formatOrderStatusVi`, `getOrderStatusBadgeClass`, `getServiceScheduleStatusVi`)
  - Sửa: `apps/web-mercur/src/app/admin/page.tsx`, `apps/web-mercur/src/app/admin/orders/page.tsx`, `apps/web-mercur/src/app/seller/orders/page.tsx`, `apps/web-mercur/src/app/orders/page.tsx`, `apps/web-mercur/src/app/orders/[id]/page.tsx`, `apps/web-mercur/src/app/checkout/success/[orderId]/page.tsx`
- **Kết quả chạy thực tế (`1280×800`):**
  - Toàn bộ dòng “Đơn hàng gần đây” hiển thị **“Đã hủy trước xác nhận”** (không còn `CANCELLED_BEFORE_CONFIRMATION`), tên cửa hàng cho phép xuống dòng riêng dưới mã đơn, cột tiền `min-w-[96px] whitespace-nowrap text-right tabular-nums` có chiều cao tối đa **`20 px`** (1 dòng duy nhất cho `170.000 ₫`, badge không che cột tiền).
  - Bấm mở chi tiết đơn `/orders/[id]` hiển thị khớp **“Đã hủy trước xác nhận”**.
- **Ảnh bằng chứng:** `docs/refactor/evidence/review-fixes/admin-orders-1280.png`

### Mục 5 — Bỏ dải “Phổ biến” khi lặp toàn bộ danh sách lưới
- **Route kiểm tra:** `/categories?type=PRODUCT` (5 món), `/categories?listingKind=RESALE` (1 món), `/categories/am-thuc-mon-ngon` (0 món), `/categories` (7 món).
- **File đã sửa:** `apps/web-mercur/src/components/enterprise/CatalogListingClient.tsx`
- **Thay đổi:** So sánh tập `Set` ID của `popularItems` (tối đa 6 mục) với tập `Set` ID của danh sách lưới hiện hành (không phụ thuộc thứ tự). Chỉ hiện dải “Phổ biến” khi tập phổ biến là tập con thực sự nhỏ hơn tập lưới (`popularIds.size < gridIds.size`).
- **Kết quả chạy thực tế:**
  - `/categories?type=PRODUCT` (5 món): `plp-popular-rail = 0`, lưới 5 món đưa lên ngay dưới bộ lọc.
  - `/categories?listingKind=RESALE` (1 món): `plp-popular-rail = 0`.
  - `/categories/am-thuc-mon-ngon` (0 món): `plp-popular-rail = 0`.
  - `/categories` (7 món): `plp-popular-rail = 1` (tập phổ biến 6 món là tập con thực sự của 7 món).

### Rà soát cách diễn đạt cho dịch vụ
- **File đã sửa:** `apps/web-mercur/src/components/enterprise/ProductDetailClient.tsx`, `apps/web-mercur/src/app/checkout/page.tsx`, `apps/web-mercur/src/app/checkout/success/[orderId]/page.tsx`, `apps/web-mercur/src/app/orders/[id]/page.tsx`, `apps/web-mercur/src/lib/order-status.ts`
- **Kết quả:** Nút chính dịch vụ đổi thành **“Gửi yêu cầu hẹn lịch”**, chú thích và màn hình xác nhận hiển thị **“Đang chờ cửa hàng xác nhận”**, chỉ hiển thị **“Đã xác nhận lịch”** khi trạng thái từ server là `CONFIRMED` trở lên.

---

### Mục 6 — Hiệu ứng gạch dưới trượt liền mạch trên thanh danh mục desktop (theo Mercur Enterprise)

#### Đối chiếu mã nguồn Mercur mở vs Mercur Enterprise Demo
- **Source mở trong workspace đã kiểm tra:**
  - `apps/web-mercur/src/components/molecules/CategoryNavbar/CategoryNavbar.tsx`
  - `apps/web-mercur/src/components/atoms/NavigationItem/NavigationItem.tsx`
  - **Nhận xét:** Bản mã nguồn mở `mercurjs/mercur` chỉ dùng lớp tĩnh `underline underline-offset-8` khi mục đang active — **không có** thanh gạch trượt dùng chung.
- **Quan sát trực tiếp từ bản demo `https://enterprise.mercurjs.com/`:**
  - Trong `<nav aria-label="Product categories"><ul>...`, Mercur Enterprise đặt **1 phần tử dùng chung duy nhất**:
    `<span aria-hidden="true" class="nav-indicator pointer-events-none absolute left-0 top-0 h-0.5 w-px bg-fg">`
  - Thanh chỉ báo bám chính xác theo bề rộng phần chữ `<span class="nav-label" data-label="...">` (có pseudo-element `::after` ẩn chiều cao 0 giữ sẵn bề rộng `font-bold`/`semibold` để hàng menu không bao giờ xê dịch khi chữ đậm lên).
  - Chuyển động điều khiển hoàn toàn trên GPU: `transform: translate(Xpx, Ypx) scaleX(W)` với `transition: opacity 0.15s ease-out, transform 0.25s cubic-bezier(0.23, 1, 0.32, 1)`.

#### Triển khai trên CoVie
- **File đã sửa:** `apps/web-mercur/src/components/enterprise/EnterpriseHeader.tsx`, `apps/web-mercur/src/app/globals.css`
- **Cơ chế:**
  - Dựng 1 thanh chỉ báo chung `[data-testid="nav-sliding-indicator"]` màu xanh ngọc CoVie `#059669`, bám theo `getBoundingClientRect()` của `.covie-nav-label`.
  - Lần hiện đầu (từ `opacity: 0` → `1`): đặt `data-instant="true"` để định vị tức thì ngay dưới nhãn đầu tiên rồi mới fade-in (không bay từ mép trái `x=0`).
  - Đổi mục (kể cả quét nhanh và đổi hướng giữa chừng `Ẩm thực → Nông sản → Đồ uống → Nông sản`, hoặc rê qua mục không có menu con như `Tất cả`, `Đồ thanh lý`): giữ `opacity: 1` và cập nhật `transform` để trình duyệt trượt mượt từ vị trí đang hiển thị.
  - Đồng bộ Mega Menu: rê chéo từ nhãn cha xuống panel vẫn giữ thanh gạch ở đúng nhóm đang mở; nhấn `Escape` đóng panel, ẩn thanh gạch và trả focus về đúng trigger mà không tự mở lại menu; dưới `prefers-reduced-motion: reduce`, thời lượng giảm về `1e-05s` (cập nhật tức thời).

#### Kết quả đo thực tế (`1280×800` & `1920×1080`)
- Độ lệch vị trí & độ rộng so với chữ “Nông sản”: `indLeft = labelLeft` (`209 px` ở `1280px`, `409 px` ở `1920px`), `indW = labelW = 64.3 px` (sai số `< 0.01 px`).
- Độ dịch chuyển ngang của nhãn kế bên (*Đồ thanh lý*): **`0 px`**.
- Rê chéo vào panel *Nông sản*: `opacity = "1"`, `panelSlug = "nong-san-thuc-pham-sach"`.
- Rê sang *Đồ thanh lý* (không có menu con): thanh trượt bám đúng chữ *Đồ thanh lý* (`widthDelta = 0.004 px`).
- Nhấn `Escape`: panel đóng (`panelExists = false`), thanh ẩn (`indOpacity = "0"`), focus trở về đúng `nav-cat-nong-san-thuc-pham-sach`.
- `prefers-reduced-motion: reduce`: `transitionDuration = 1e-05s`.

#### Hai clip tốc độ 1× so sánh trực tiếp (cùng viewport `1280×800`, cùng chuỗi thao tác)
- **Clip Mercur Enterprise (1×):** `docs/refactor/evidence/review-fixes/mercur-nav-underline-1280.webm`
- **Clip CoVie (1×):** `docs/refactor/evidence/review-fixes/covie-nav-underline-1280.webm`

---

## Phân biệt phạm vi đã kiểm tra
- **Đã kiểm tra trực tiếp trên trình duyệt thật (`http://localhost:3001` + API `http://localhost:8081`):** Toàn bộ 6 mục sửa lỗi + diễn đạt dịch vụ, tìm kiếm mobile `"rau"`, đóng menu bằng `Escape`, luồng lọc → chi tiết → Back, bảng Admin `1280×800`, đơn hàng chi tiết, Hero ở `390/768/1280/1920 px`, và 2 clip 1× Mercur vs CoVie.
- **Kiểm tra bằng mã nguồn & tĩnh (`tsc`/`eslint`/`next build`):** Các nhánh trạng thái phụ ít gặp (ví dụ `DISPUTED`, `EXPIRED`, `CANCELLED_BY_ADMIN`) trong `order-status.ts` đã được ánh xạ đầy đủ và biên dịch sạch nhưng fixture cục bộ hiện không có sẵn đơn ở tất cả trạng thái đó.
- **Còn giới hạn từ backend (không bị chặn cho 6 mục này):** Khóa slot lịch dịch vụ thời gian thực (backend chưa có endpoint slot lock riêng, nên giao diện dịch vụ phản ánh trung thực trạng thái chờ cửa hàng xác nhận).
