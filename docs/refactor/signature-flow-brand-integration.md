# CoVie — Triển khai nhận diện Concept D: Signature Flow (`apps/web-mercur`)

- **Nhánh:** `refactor/mercur-first-ui`
- **Frontend đích:** `apps/web-mercur` (`http://localhost:3001`, bản production `next start`) — bảo toàn hoàn toàn nền UI Mercur và không chỉnh sửa `apps/web/` legacy, DB, API, Docker, Redis hay Orvetrio.
- **Bộ asset nguồn:** `CoVie_Brand_Kit_V1.zip` (21 file gốc: 12 SVG + 6 PNG + 1 ICO đưa vào runtime; 2 file Markdown hướng dẫn không đưa vào `public/`).

---

## 1. Asset Mapping (`apps/web-mercur/public/brand/covie/`)

| Ngữ cảnh sử dụng | Asset vector / raster trực tiếp | Ghi chú |
|---|---|---|
| Header Desktop / Tablet / Mobile (`≥ 360px`), Footer, Auth, Sidebar mở (Light) | `/brand/covie/logo-light.svg` | `viewBox 414.25 × 107.00` (tỷ lệ `3.87:1`), `object-fit: contain`, không kéo giãn/cắt đuôi lá |
| Header / Footer / Auth / Sidebar mở (Dark Mode & system dark) | `/brand/covie/logo-dark.svg` | Chuyển đổi bằng CSS (`html.dark` + `@media (prefers-color-scheme: dark)`), không CSS filter/invert, không chớp nháy khi hydrate |
| Mobile siêu nhỏ (`< 360px`, kiểm ở `320px`) & Sidebar Seller/Admin thu gọn | `/brand/covie/symbol-light.svg`, `/brand/covie/symbol-dark.svg` | `viewBox 114.75 × 101.50` (`34 × 30 px`) |
| Nền tương phản đơn sắc & wordmark độc lập (hỗ trợ sẵn trong `BrandLogo`) | `logo-black.svg`, `logo-white.svg`, `symbol-black.svg`, `symbol-white.svg`, `wordmark-*.svg` | Tải trực tiếp từ `/brand/covie/` khi truyền `variant` / `theme` |
| Favicon Next.js & trình duyệt | `apps/web-mercur/src/app/favicon.ico` + `/brand/covie/favicon.ico` | Thay thế hoàn toàn favicon Mercur cũ (`15,086 B` → `4,252 B`), đồng bộ `metadata.icons` |
| Apple Touch Icon & App Icons | `/brand/covie/apple-touch-icon.png` (`180×180`), `/brand/covie/icon-192.png`, `/brand/covie/icon-512.png`, `/brand/covie/icon-maskable.png` | Đồng bộ trong `metadata.icons`; không tạo PWA/Service Worker giả |
| Social / OpenGraph preview | `/brand/covie/logo-light.png` (`2400×620`) | Khai báo cùng `metadataBase` trong `src/app/layout.tsx` |

---

## 2. Danh sách file thêm mới và cập nhật

### Thêm mới
- `apps/web-mercur/public/brand/covie/*` (19 asset: 12 SVG + 6 PNG + 1 ICO)
- `apps/web-mercur/src/components/brand/BrandLogo.tsx` (Component dùng chung hỗ trợ `variant="full|symbol|wordmark"`, `theme="auto|light|dark|black|white"`, `size`, `width`/`height`, `decorative`, `priority`)
- `apps/web-mercur/src/components/brand/ThemeToggleButton.tsx` (Nút chuyển Light/Dark dùng `useSyncExternalStore`, đồng bộ `localStorage` & `prefers-color-scheme`, không tạo theme provider thứ hai)

### Cập nhật
- `apps/web-mercur/src/app/favicon.ico` (thay bằng favicon Signature Flow)
- `apps/web-mercur/src/app/layout.tsx` (`metadataBase`, `metadata.icons`, `openGraph.images`, inline script khởi tạo theme trước khi paint để tránh FOUC/nhấp nháy logo)
- `apps/web-mercur/src/app/globals.css` (quy tắc hiển thị `.covie-brand-light`/`.covie-brand-dark` theo theme + override nền tối hài hòa cho Dark Mode, giữ nguyên 100% Light Mode Mercur)
- `apps/web-mercur/tailwind.config.ts` (bật `darkMode: 'class'`)
- `apps/web-mercur/src/components/enterprise/CovieLogo.tsx` (ủy quyền hoàn toàn về `BrandLogo`, loại bỏ 100% inline SVG L1 Market Pin cũ)
- `apps/web-mercur/src/components/enterprise/EnterpriseHeader.tsx` (tích hợp `BrandLogo` responsive: `320px` → `symbol 34×30`, `390px` → `full 122×32`, `768px` → `full 138×36`, `≥1024px` → `full 158×41`; thêm `ThemeToggleButton`)
- `apps/web-mercur/src/components/enterprise/EnterpriseFooter.tsx` (`BrandLogo` full auto light/dark + tagline)
- `apps/web-mercur/src/app/login/page.tsx` & `apps/web-mercur/src/app/register/page.tsx` (`BrandLogo size="auth"` ở đầu thẻ xác thực)
- `apps/web-mercur/src/components/workspace/WorkspaceShell.tsx`, `SellerWorkspaceFrame.tsx`, `AdminWorkspaceFrame.tsx` (hỗ trợ thu gọn/mở rộng sidebar desktop: `full` khi mở, `symbol` khi thu gọn; link logo về đúng trang chủ workspace `/seller` và `/admin`)

---

## 3. Kết quả kiểm thử & lệnh đã chạy

| Lệnh / Bộ kiểm thử | Kết quả | Chi tiết |
|---|---|---|
| `pnpm typecheck` (`tsc --noEmit`) | **PASS (exit 0)** | 0 lỗi |
| `pnpm lint` (`eslint .`) | **PASS (exit 0)** | 0 lỗi, 0 cảnh báo |
| `pnpm build` (`next build`) | **PASS (exit 0)** | 34/34 route biên dịch sạch, 0 cảnh báo `metadataBase` |
| `verify-signature-flow-brand.mjs` | **10/10 PASS (exit 0)** | 16/16 URL asset/favicon HTTP `200`; Light/Dark + reload giữ đúng `logo-dark.svg`; `overflow: false` tại `320`, `390`, `768`, `1440`, `1920 px`; Auth Light/Dark; Seller & Admin expanded (`logo-*`) & collapsed (`symbol-*`); `pageErrors=0, consoleErrors=0` |
| `verify-review-fixes.mjs` (hồi quy Mercur UI + thương mại) | **11/11 PASS (exit 0)** | Gạch dưới trượt GPU `1280/1920 px`, PDP 1 món `85.000 ₫`, CTA thực phẩm, Hero mobile/desktop, bảng Admin 1 dòng, bỏ dải Phổ biến trùng tập — không phát sinh hồi quy |

---

## 4. Ảnh chụp thực tế trong repo (`docs/refactor/evidence/signature-flow/`)
- Public Desktop Light (`1440×900` & `1920×1080`): `brand-public-desktop-1440-light.png`, `brand-public-1920-light.png`
- Public Desktop Dark (`1440×900`): `brand-public-desktop-1440-dark.png`
- Tablet (`768×1024`): `brand-public-tablet-768.png`
- Mobile (`390×844` full & `320×640` symbol): `brand-public-mobile-390.png`, `brand-public-mobile-320-symbol.png`
- Auth (`/login` Light & Dark): `brand-auth-login-light.png`, `brand-auth-login-dark.png`
- Seller Sidebar mở & thu gọn (`1440×900`): `brand-seller-expanded-1440.png`, `brand-seller-collapsed-1440.png`
- Admin Sidebar mở (Light) & thu gọn (Dark, `1440×900`): `brand-admin-expanded-light-1440.png`, `brand-admin-collapsed-dark-1440.png`

---

## 5. Vấn đề còn lại / phạm vi không thay đổi
- Không chỉnh sửa `apps/web/` (frontend legacy cổng 3000) theo nguyên tắc chỉ triển khai trên workspace Mercur đích (`apps/web-mercur`) và không xóa/sửa legacy chưa được yêu cầu.
- Không tạo file PWA manifest/service worker mới vì dự án không có PWA sẵn (tuân thủ `BRAND_GUIDELINES.md`).
