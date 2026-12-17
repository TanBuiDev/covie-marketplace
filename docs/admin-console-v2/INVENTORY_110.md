# CoVie Admin Console V2 — 110 Functional Group Inventory (Phase 05 Complete — Dev Env)

> Full programmatic accounting of all **110 functional IDs (`A01–N09`)** audited by [audit-admin-inventory.mjs](file:///e:/WebApp/CoVie/apps/web-mercur/scripts/qa/audit-admin-inventory.mjs).
>
> **Strict separation:**
> - **Impl Status** reflects verified code & runtime behavior (`REAL_WRITE_VERIFIED` requires real write execution + read-back + RBAC + audit where applicable; never substituted by `GET 200`, screenshot, or build count).
> - **Policy Status** tracks Owner decisions `POL-01..POL-07` independently from implementation status.

---

## Summary Counts (Computed & Verified Programmatically from 110 Rows)

### By Implementation / Verification Status
| Impl Status | Count | Scope Summary |
|---|---:|---|
| `REAL_WRITE_VERIFIED` | **33** | `C07` (Live E2E) · 9 isolated disposable-DB writes (`C06, D08, E07, H01, I04, I05, J02, N01, N06`) · 23 Phase 05 writes (`B08*, B09*, G06*, I07*, K01-K07, H02-H05, L01-L02, L05-L07, M02-M04*`) |
| `REAL_READ_VERIFIED` | **70** | Live Spring Boot `GET` / operational reports / CSV / reputation / direct payment / shipping `null` preservation verified (`HTTP 200` + live UI) |
| `REAL_WRITE_UNVERIFIED` | **0** | All 9 prior unverified write IDs closed via `AdminDeferredNineWritesIntegrationTest` on disposable Testcontainers DB |
| `HYBRID_READ_MOCK` | **0** | Every former hybrid item is now either live-wired & verified or explicitly deferred by Owner policy |
| `MOCK_DEV` | **1** | `N03` (Email SMTP configuration — masked read-only integration card, no online SMTP write API) |
| `DEFERRED_POLICY` | **6** | `G03*, G09*` (`POL-01`), `G05*` (`POL-02`), `H06*` (`POL-04`), `C09*, E08*` (`POL-07`) — explicitly deferred by Owner |
| **Total** | **110** | `33 + 70 + 0 + 0 + 1 + 6 = 110` (0 duplicates, 0 missing) |

### By Policy Decision Status
| Policy Status Bucket | Count | Breakdown |
|---|---:|---|
| `NONE (Existing / No Policy Blocker)` | **90** | Existing CoVie endpoints + Phase 05 Support/CMS/Knowledge features without deferred policy |
| `LOCKED_ACTIVE (POL-01..POL-07 Implemented/Verified)` | **14** | `POL-03`: 4 (`B08*, B09*, G06*, I07*`) · `POL-04`: 2 (`H03*, H04*` draft-only) · `POL-05`: 3 (`M02, M03, M04*`) · `POL-06`: 3 (`J05*, J06*, J07*`) · `POL-07`: 2 (`A07*, E06*`) |
| `DEFERRED (POL-01..POL-07 Deferred by Owner)` | **6** | `POL-01`: 2 (`G03*, G09*`) · `POL-02`: 1 (`G05*`) · `POL-04`: 1 (`H06*`) · `POL-07`: 2 (`C09*, E08*`) |
| **Total** | **110** | `90 + 14 + 6 = 110` |

---

## A — Tổng quan & Phân tích (7)

| ID | Chức năng | Thao tác người dùng thực hiện được | Route / Tab / Action | API Endpoint | Impl Status | Policy Gate | Bằng chứng kiểm tra hành vi |
|---|---|---|---|---|---|---|---|
| A01 | Executive Dashboard | Xem 4 KPI tổng quan, chọn kỳ `7/30/90 ngày`, xuất CSV, làm mới, nhấp mã đơn mở lịch sử Admin | `/admin` | `GET /api/v1/admin/analytics/overview?days=7,30,90` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteA/B/E`): test cả dữ liệu thật & dữ liệu rỗng (`0/0`) |
| A02 | Doanh thu & GMV | Xem GMV hợp lệ theo kỳ (`Asia/Ho_Chi_Minh`), đối chiếu biểu đồ `dailySeries` & Seller Billing | `/admin` + `/admin/reports` | `GET /api/v1/admin/analytics/overview`, `GET /api/v1/admin/billing/overview` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteB`) + `AdminPhase05IntegrationTest` |
| A03 | Phân tích đơn hàng | Xem biểu đồ phân bổ trạng thái đơn theo kỳ và bảng đơn toàn sàn | `/admin` + `/admin/orders` | `GET /api/v1/admin/analytics/overview`, `GET /api/v1/admin/orders` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteB/E`) |
| A04 | Phân tích khách hàng | Xem số đếm người dùng (không `%` giả), vai trò và huy hiệu uy tín | `/admin` + `/admin/users` | `GET /api/v1/admin/analytics/overview`, `GET /api/v1/admin/users` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteB`) + `qa:phase05:e2e` |
| A05 | Phân tích người bán | Xem tỷ lệ cửa hàng hoạt động (`active/total`), mẫu đơn gần đây và danh sách đối tác | `/admin` + `/admin/merchants` | `GET /api/v1/admin/analytics/overview`, `GET /api/v1/admin/merchants` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteB`: `4/4 100%` & `0/0 Chưa có dữ liệu`) |
| A06 | Phân tích theo khu vực | Lọc báo cáo vận hành theo địa bàn, xem độ phủ khu vực & điểm bán | `/admin/reports` + `/admin/zones` + `/admin/shops` | `GET /api/v1/admin/reports/operations`, `/location-areas`, `/shops` | `REAL_READ_VERIFIED` | `NONE` | `AdminPhase05IntegrationTest` lọc theo `locationAreaId` + `qa:admin:e2e` |
| A07* | Báo cáo vận hành & CSV* | Lọc theo thời gian, trạng thái đơn, cửa hàng, địa bàn; xuất CSV dùng chung bộ lọc (báo cáo tùy biến hoãn theo POL-07) | `/admin/reports` | `GET /api/v1/admin/reports/operations`, `/operations/export` | `REAL_READ_VERIFIED` | `LOCKED_IMPLEMENT (POL-07)` | `AdminPhase05IntegrationTest` đối chiếu fixture biết trước & CSV 2 dòng khớp bộ lọc + `qa:phase05:e2e` |

## B — Đơn hàng & Giao dịch (9)

| ID | Chức năng | Thao tác người dùng thực hiện được | Route / Tab / Action | API Endpoint | Impl Status | Policy Gate | Bằng chứng kiểm tra hành vi |
|---|---|---|---|---|---|---|---|
| B01 | Tất cả đơn hàng | Xem bảng đơn toàn sàn, tìm mã đơn, mở Detail Sheet | `/admin/orders` | `GET /api/v1/admin/orders` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| B02 | Chi tiết & lịch sử đơn hàng | Nhấp mã đơn từ Dashboard mở `/admin/orders/[orderId]/history`, xem sự kiện + phí giao (POL-06) + thanh toán trực tiếp (POL-02) | `/admin/orders/[orderId]` + `/history` | `GET /api/v1/admin/orders/{id}`, `/events`, `/direct-payment` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteA` click thực tế + `SuiteE` redirect) + `AdminPhase05IntegrationTest` |
| B03 | Đơn chờ xác nhận | Lọc đơn ở trạng thái `PENDING_CONFIRMATION` | `/admin/orders` | `GET /api/v1/admin/orders?status=PENDING_CONFIRMATION` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| B04 | Đơn đang xử lý | Lọc đơn đã xác nhận / đang chuẩn bị | `/admin/orders` | `GET /api/v1/admin/orders?status=CONFIRMED` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| B05 | Đơn đang giao | Lọc và theo dõi đơn đang giao nhận | `/admin/orders` + `/history` | `GET /api/v1/admin/orders`, `/events` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| B06 | Đơn hoàn thành | Lọc đơn hoàn tất (tách biệt với xác nhận thanh toán trực tiếp theo POL-02) | `/admin/orders` + `/admin/marketplace-finance` | `GET /api/v1/admin/orders`, `/reports/operations` | `REAL_READ_VERIFIED` | `NONE` | `AdminPhase05IntegrationTest` + `qa:admin:e2e` |
| B07 | Đơn đã hủy | Lọc và xem lịch sử đơn đã hủy | `/admin/orders` | `GET /api/v1/admin/orders` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteA`) |
| B08* | Đổi trả & hoàn trực tiếp* | Buyer mở yêu cầu từ đơn thật theo đúng hạn `/policies/returns` (`2h/7d/48h/24h`); Seller phản hồi đổi/làm lại/hoàn trực tiếp; CSKH ghi riêng Đã đồng ý hoàn & Đã xác nhận hoàn (không chuyển tiền) | `/orders/[id]`, `/seller/support`, `/admin/support` | `POST/GET /api/v1/me/support-cases`, `/merchants/{id}/support-cases`, `/admin/support-cases/*` | `REAL_WRITE_VERIFIED` | `LOCKED_IMPLEMENT (POL-03)` | `AdminPhase05IntegrationTest` (boundary 2 phía 4 nhóm + thiếu timestamp + isolation + idempotency) + `qa:phase05:e2e` (`19/19 PASS` 3 phiên Buyer/Seller/SUPPORT-only) |
| B09* | Tranh chấp đơn hàng* | Vòng đời xuyên vai trò Buyer -> Seller -> SUPPORT-only -> Re-login Buyer/Seller dùng chung hồ sơ, hội thoại công khai/nội bộ và lịch sử bất biến | `/orders/[id]`, `/seller/support`, `/admin/support` | `POST/GET /api/v1/me/support-cases`, `/merchants/{id}/support-cases`, `/admin/support-cases/*` | `REAL_WRITE_VERIFIED` | `LOCKED_IMPLEMENT (POL-03)` | `AdminPhase05IntegrationTest` + `qa:phase05:e2e` (`19/19 PASS`: xác minh sau đăng nhập lại trên `UI-ORD-P05-E2E`, 0 rò ghi chú nội bộ) |

## C — Sản phẩm & Danh mục (10)

| ID | Chức năng | Thao tác người dùng thực hiện được | Route / Tab / Action | API Endpoint | Impl Status | Policy Gate | Bằng chứng kiểm tra hành vi |
|---|---|---|---|---|---|---|---|
| C01 | Tất cả sản phẩm | Xem bảng tin đăng sản phẩm, tìm kiếm, mở Sheet chi tiết | `/admin/listings` | `GET /api/v1/admin/catalog-items` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| C02 | Dịch vụ | Lọc tin đăng dịch vụ (`SERVICE`) | `/admin/listings` | `GET /api/v1/admin/catalog-items?type=SERVICE` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| C03 | Đồ thanh lý | Lọc tin đăng thanh lý (`RESALE`) | `/admin/listings` | `GET /api/v1/admin/catalog-items` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| C04 | Sản phẩm chờ duyệt | Xem tin đăng chờ duyệt trên Listings & Moderation | `/admin/listings` + `/admin/moderation` | `GET /api/v1/admin/catalog-items`, `/moderation-cases` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| C05 | Sản phẩm bị từ chối | Lọc và xem tin đăng bị từ chối/ẩn | `/admin/listings` + `/admin/moderation` | `GET /api/v1/admin/catalog-items`, `/moderation-cases` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| C06 | Sản phẩm vi phạm | Gắn cờ vi phạm mở hồ sơ kiểm duyệt cho tin đăng kèm `Idempotency-Key` & audit | `/admin/listings` | `POST /api/v1/admin/catalog-items/{itemId}/moderation-cases` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminDeferredNineWritesIntegrationTest`: test ghi trên DB dùng một lần, RBAC 403 non-admin, xác minh audit `ADMIN_MODERATION_CASE_OPENED` |
| C07 | Danh mục ngành hàng | Xem, tạo, sửa, xóa danh mục ngành hàng | `/admin/categories` | `GET/POST/PUT/DELETE /api/v1/admin/categories` | `REAL_WRITE_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteC`): live `POST 201 -> PUT 200 -> DELETE 204` + cleanup |
| C08 | Thuộc tính & biến thể | Xem Sheet thuộc tính động và tùy chọn của từng danh mục | `/admin/categories` | `GET /api/v1/admin/categories/{id}` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| C09* | Thương hiệu* | Hoãn quản lý thực thể Thương hiệu độc lập theo quyết định POL-07 | `/admin/categories` (taxonomy scope) | Hoãn theo POL-07 | `DEFERRED_POLICY` | `DEFERRED (POL-07)` | Đã ghi nhận hoãn chính thức trong `PHASE05_BACKEND_BACKLOG.md` |
| C10 | Tồn kho & tình trạng hàng hóa | Giám sát `listingStatus` phía Admin (tồn kho chi nhánh do Seller quản lý tại `/seller/inventory`) | `/admin/listings` | `GET /api/v1/admin/catalog-items` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |

## D — Người bán & Cửa hàng (9)

| ID | Chức năng | Thao tác người dùng thực hiện được | Route / Tab / Action | API Endpoint | Impl Status | Policy Gate | Bằng chứng kiểm tra hành vi |
|---|---|---|---|---|---|---|---|
| D01 | Danh sách người bán | Xem danh sách merchant, tìm kiếm, lọc trạng thái | `/admin/merchants` | `GET /api/v1/admin/merchants` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| D02 | Hồ sơ đăng ký bán hàng | Xem trạng thái hồ sơ đối tác mới và hàng đợi kiểm duyệt | `/admin/merchants` + `/admin/moderation` | `GET /api/v1/admin/merchants`, `/moderation-cases` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| D03 | Xác minh người bán | Xem trạng thái xác minh (`moderationStatus`) trên bảng & Detail Sheet | `/admin/merchants` | `GET /api/v1/admin/merchants` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| D04 | Chi tiết người bán | Mở Detail Sheet xem thông tin đối tác & liên kết gian hàng công khai | `/admin/merchants` | `GET /api/v1/admin/merchants` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| D05 | Quản lý cửa hàng / điểm bán | Xem chi nhánh, địa chỉ, địa bàn và năng lực Pickup/Delivery/Service | `/admin/shops` | `GET /api/v1/admin/shops` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| D06 | Hiệu suất người bán | Xem mẫu cửa hàng phát sinh đơn, báo cáo vận hành lọc theo cửa hàng & uy tín merchant | `/admin` + `/admin/reports` | `GET /api/v1/admin/reports/operations`, `/reputation/merchants` | `REAL_READ_VERIFIED` | `NONE` | `AdminPhase05IntegrationTest` + `qa:admin:e2e` |
| D07 | Vi phạm người bán | Theo dõi hồ sơ kiểm duyệt đối tượng `MERCHANT` | `/admin/moderation` | `GET /api/v1/admin/moderation-cases` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| D08 | Đình chỉ & khôi phục | Tạm ngưng & khôi phục đối tác kèm lý do kiểm toán và `Idempotency-Key` | `/admin/merchants` | `POST /api/v1/admin/merchants/{id}/suspend`, `/restore` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminDeferredNineWritesIntegrationTest`: test ghi trên DB dùng một lần, đọc lại `SUSPENDED` -> `ACTIVE` |
| D09 | Gói dịch vụ người bán | Xem danh sách gói thuê bao Seller Billing hiện hành | `/admin/billing` | `GET /api/v1/admin/billing/subscriptions` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |

## E — Khách hàng & Người dùng (8)

| ID | Chức năng | Thao tác người dùng thực hiện được | Route / Tab / Action | API Endpoint | Impl Status | Policy Gate | Bằng chứng kiểm tra hành vi |
|---|---|---|---|---|---|---|---|
| E01 | Danh sách người dùng | Xem bảng người dùng, tìm kiếm, lọc trạng thái và xem cột uy tín | `/admin/users` | `GET /api/v1/admin/users`, `/reputation/users` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteD/E`) + `qa:phase05:e2e` |
| E02 | Hồ sơ chi tiết | Mở Detail Sheet xem vai trò, trạng thái, ngày tạo | `/admin/users` | `GET /api/v1/admin/users` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| E03 | Lịch sử giao dịch | Tra cứu đơn và lịch sử sự kiện giao dịch | `/admin/orders` + `/history` | `GET /api/v1/admin/orders` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteA/E`) |
| E04 | Hoạt động tài khoản | Theo dõi nhật ký bảo mật và kiểm toán | `/admin/audit` | `GET /api/v1/admin/audit-logs` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteC/E`) |
| E05 | Đánh giá & phản hồi | Kiểm duyệt đánh giá & kiểm soát dựng lại điểm đánh giá | `/admin/moderation` + `/admin/settings` | `GET /api/v1/admin/moderation-cases`, `/settings` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| E06* | Cảnh báo uy tín người dùng* | Hiển thị cảnh báo uy tín theo quy tắc hiện hữu (`ReputationReadService`); tài khoản mới hiện "Chưa đủ dữ liệu"; không tự động khóa tài khoản | `/admin/users` (Cột Uy tín) | `GET /api/v1/admin/reputation/users` | `REAL_READ_VERIFIED` | `LOCKED_IMPLEMENT (POL-07)` | `AdminPhase05IntegrationTest` (tài khoản mới -> "Chưa đủ dữ liệu", 40% -> warningFlag=true nhưng vẫn `ACTIVE`) + `qa:phase05:e2e` |
| E07 | Khóa & mở khóa tài khoản | Tạm khóa & khôi phục tài khoản kèm lý do và `Idempotency-Key` | `/admin/users` | `POST /api/v1/admin/users/{id}/suspend`, `/restore` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminDeferredNineWritesIntegrationTest`: RBAC 403 non-admin, ghi & đọc lại `SUSPENDED` -> `ACTIVE` trên DB dùng một lần |
| E08* | Phân nhóm khách hàng marketing* | Hoãn phân nhóm marketing theo POL-07 (lọc theo vai trò/trạng thái sẵn có ở E01) | `/admin/users` | Hoãn theo POL-07 | `DEFERRED_POLICY` | `DEFERRED (POL-07)` | Đã ghi nhận hoãn chính thức theo POL-07 |

## F — Nhu cầu cộng đồng (6)

| ID | Chức năng | Thao tác người dùng thực hiện được | Route / Tab / Action | API Endpoint | Impl Status | Policy Gate | Bằng chứng kiểm tra hành vi |
|---|---|---|---|---|---|---|---|
| F01 | Danh sách nhu cầu tìm mua | Xem toàn bộ nhu cầu, tìm kiếm, mở Sheet chi tiết | `/admin/needs` | `GET /api/v1/admin/need-requests` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| F02 | Nhu cầu chờ duyệt | Theo dõi nhu cầu cần kiểm duyệt qua Needs & Moderation | `/admin/needs` + `/admin/moderation` | `GET /api/v1/admin/need-requests`, `/moderation-cases` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| F03 | Nhu cầu đang mở | Xem số đếm nhu cầu mở trên Dashboard & lọc trạng thái `ACTIVE` | `/admin` + `/admin/needs` | `GET /api/v1/admin/analytics/overview`, `/need-requests` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteB/E`) |
| F04 | Nhu cầu đã hoàn thành | Lọc và xem chi tiết nhu cầu đã đóng/hoàn tất | `/admin/needs` | `GET /api/v1/admin/need-requests` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| F05 | Phản hồi & báo giá | Xem chi tiết nhu cầu và mở liên kết `/needs/[id]` | `/admin/needs` | `GET /api/v1/admin/need-requests` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| F06 | Nội dung vi phạm (Nhu cầu) | Theo dõi hồ sơ báo cáo nội dung nhu cầu trong hàng đợi kiểm duyệt | `/admin/moderation` | `GET /api/v1/admin/moderation-cases` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |

## G — Tài chính & Thanh toán (10)

| ID | Chức năng | Thao tác người dùng thực hiện được | Route / Tab / Action | API Endpoint | Impl Status | Policy Gate | Bằng chứng kiểm tra hành vi |
|---|---|---|---|---|---|---|---|
| G01 | Tổng quan tài chính | Xem 4 KPI Seller Billing + chính sách 0% hoa hồng & đối chiếu thanh toán trực tiếp | `/admin/billing` + `/admin/marketplace-finance` | `GET /api/v1/admin/billing/overview`, `/reports/operations` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` + `qa:phase05:e2e` (cờ tiền giữ OFF) |
| G02 | Giao dịch thanh toán | Xem bảng hóa đơn Seller Billing & trạng thái thanh toán trực tiếp tách bạch trạng thái đơn | `/admin/billing` + `/admin/orders/[orderId]/history` | `GET /api/v1/admin/billing/invoices`, `GET/PUT /api/v1/admin/orders/{id}/direct-payment` | `REAL_READ_VERIFIED` | `NONE` | `AdminPhase05IntegrationTest` + `qa:admin:e2e` |
| G03* | Hoa hồng nền tảng* | Hoãn khấu trừ hoa hồng theo POL-01 (0% mọi ngành hàng; hiển thị nhãn 0% minh bạch) | `/admin/marketplace-finance` | Hoãn theo POL-01 (`commission = 0`) | `DEFERRED_POLICY` | `DEFERRED (POL-01)` | `AdminPhase05IntegrationTest` & `qa:phase05:e2e` xác nhận `platformCommissionVnd = 0` và nhãn `0% · 0 ₫` |
| G04 | Đối soát | Xem cảnh báo đối soát Seller Billing và quyền `finance-access` | `/admin/billing` | `GET /api/v1/admin/billing/overview` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| G05* | Thanh toán / chi trả cho người bán* | Hoãn kỳ chi trả, ngưỡng chi trả và cổng payout theo POL-02 (khách thanh toán trực tiếp cho cửa hàng) | `/admin/marketplace-finance` | Hoãn theo POL-02 | `DEFERRED_POLICY` | `DEFERRED (POL-02)` | Đã bỏ toàn bộ bảng payout giả; hiển thị rõ nhãn hoãn theo POL-02 |
| G06* | Hoàn tiền trực tiếp (theo dõi 2 mốc)* | Ghi nhận tách biệt "Đã đồng ý hoàn" và "Đã xác nhận hoàn" kèm người xác nhận, thời gian và căn cứ; **không tạo lệnh chuyển tiền** | `/admin/support` + `/admin/marketplace-finance` | `POST /api/v1/admin/support-cases/{id}/refund-agreement`, `/refund-confirmation` | `REAL_WRITE_VERIFIED` | `LOCKED_IMPLEMENT (POL-03)` | `AdminPhase05IntegrationTest` (chặn xác nhận trước đồng ý `409`, audit 2 mốc) + `qa:phase05:e2e` |
| G07 | Hóa đơn | Xem bảng hóa đơn Seller Billing và xuất CSV | `/admin/billing` | `GET /api/v1/admin/billing/invoices`, `/export` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| G08 | Thuê bao | Xem bảng gói thuê bao Seller Billing | `/admin/billing` | `GET /api/v1/admin/billing/subscriptions` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| G09* | Phí dịch vụ / xử lý sàn* | Hoãn phí xử lý sàn theo POL-01 (`0 ₫` mọi ngành hàng) | `/admin/marketplace-finance` | Hoãn theo POL-01 (`processingFee = 0`) | `DEFERRED_POLICY` | `DEFERRED (POL-01)` | `AdminPhase05IntegrationTest` & `qa:phase05:e2e` xác nhận `0 ₫` |
| G10 | Báo cáo tài chính & vận hành | Xem báo cáo vận hành lọc đa tiêu chí, GMV vs Billing và xuất CSV đồng bộ | `/admin/reports` + `/admin/billing` | `GET /api/v1/admin/reports/operations`, `/export`, `/billing/overview` | `REAL_READ_VERIFIED` | `NONE` | `AdminPhase05IntegrationTest` + `qa:phase05:e2e` |

## H — Marketing & Tăng trưởng (7)

| ID | Chức năng | Thao tác người dùng thực hiện được | Route / Tab / Action | API Endpoint | Impl Status | Policy Gate | Bằng chứng kiểm tra hành vi |
|---|---|---|---|---|---|---|---|
| H01 | Chiến dịch quảng cáo | Xem, tạo và duyệt chiến dịch quảng cáo với `If-Match` ETag | `/admin/ads` | `GET/POST /api/v1/admin/ads`, `POST /{id}/review` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminDeferredNineWritesIntegrationTest`: tạo `201` + `ETag` -> duyệt `POST /review` (`APPROVED`) trên DB dùng một lần |
| H02 | Quản lý banner / khối nội dung | Bật/tắt và chỉnh sửa khối nội dung Storefront với `If-Match` ETag và ghi audit | `/admin/storefront-cms` | `GET/PUT /api/v1/admin/storefront-cms/blocks/{slotKey}` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminPhase05IntegrationTest` (`428/200/409`) + `qa:phase05:e2e` (`19/19 PASS`: sửa -> đọc trực tiếp DOM công khai -> khôi phục sạch) |
| H03* | Bản nháp mã khuyến mãi cửa hàng* | Cửa hàng tự tạo/lưu/xóa bản nháp khuyến mãi tài trợ 100% (`platformBudgetVnd = 0`); áp mã checkout hoãn theo POL-04 | `/seller/promotions` + `/admin/storefront-cms` | `GET/POST/PUT/DELETE /api/v1/merchants/{id}/promotion-drafts`, `GET /api/v1/admin/promotion-drafts` | `REAL_WRITE_VERIFIED` | `LOCKED_IMPLEMENT (POL-04)` | `AdminPhase05IntegrationTest` (cross-merchant `404`, `MERCHANT_ONLY`, `0 ₫`) + `qa:phase05:e2e` (lưu, reload, Admin thấy, cleanup) |
| H04* | Bản nháp chương trình khuyến mãi* | Quản lý bản nháp chương trình khuyến mãi theo cửa hàng (draft-only; checkout giữ nguyên giá) | `/seller/promotions` + `/admin/storefront-cms` | `GET/POST/PUT/DELETE /api/v1/merchants/{id}/promotion-drafts` | `REAL_WRITE_VERIFIED` | `LOCKED_IMPLEMENT (POL-04)` | `AdminPhase05IntegrationTest` + `qa:phase05:e2e` (`checkoutApplicationEnabled = false`) |
| H05 | Bộ sưu tập nổi bật | Chỉnh sửa cấu hình khối `HOME_COLLECTION` thật trong DB với `If-Match` và hiển thị live trên `/` | `/admin/storefront-cms` (`HOME_COLLECTION`) + `/` | `PUT /api/v1/admin/storefront-cms/blocks/HOME_COLLECTION` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminPhase05IntegrationTest` + `qa:phase05:e2e` (xác minh tiêu đề/phụ đề live trên `/` và khôi phục sạch) |
| H06* | Thông báo marketing hàng loạt* | Hoãn gửi thông báo marketing hàng loạt theo POL-04 (chỉ gắn nhãn hoãn trên UI) | `/admin/storefront-cms` | Hoãn theo POL-04 | `DEFERRED_POLICY` | `DEFERRED (POL-04)` | Nhãn hoãn hiển thị rõ trên tab Khuyến mãi `/admin/storefront-cms` |
| H07 | Phân tích hiệu quả chiến dịch | Xem thống kê & ngân sách chiến dịch Ads thật + danh sách bản nháp khuyến mãi thật | `/admin/ads` + `/admin/storefront-cms` | `GET /api/v1/admin/ads`, `GET /api/v1/admin/promotion-drafts` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` + `qa:phase05:e2e` |

## I — Kiểm duyệt & An toàn (8)

| ID | Chức năng | Thao tác người dùng thực hiện được | Route / Tab / Action | API Endpoint | Impl Status | Policy Gate | Bằng chứng kiểm tra hành vi |
|---|---|---|---|---|---|---|---|
| I01 | Trung tâm kiểm duyệt | Xem hàng đợi kiểm duyệt (nhóm `MODERATION` hoặc `SYSTEM_ADMIN`), mở chi tiết từng hồ sơ | `/admin/moderation` | `GET /api/v1/admin/moderation-cases` | `REAL_READ_VERIFIED` | `NONE` | `AdminPhase05IntegrationTest` (RBAC nhóm `MODERATION` 200, `SUPPORT`/`FINANCE` 403) + `qa:admin:e2e` |
| I02 | Hồ sơ chờ xử lý | Lọc tab `OPEN` và xem huy hiệu số lượng trên sidebar | `/admin/moderation` | `GET /api/v1/admin/moderation-cases?status=OPEN` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteB/E`) |
| I03 | Báo cáo vi phạm | Xem chi tiết hồ sơ báo cáo người dùng | `/admin/moderation/[caseId]` | `GET /api/v1/admin/moderation-cases/{caseId}` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`: render thật `SPAM_OR_MISLEADING`, `CATALOG_ITEM`) |
| I04 | Kiểm duyệt sản phẩm | Ẩn & khôi phục sản phẩm vi phạm từ hồ sơ kiểm duyệt kèm `Idempotency-Key` & audit | `/admin/moderation/[caseId]` | `POST /api/v1/admin/moderation-cases/{caseId}/hide-content`, `/restore-content` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminDeferredNineWritesIntegrationTest`: ẩn -> `HIDDEN`, khôi phục -> `APPROVED`, xác minh 2 dòng audit trên DB dùng một lần |
| I05 | Kiểm duyệt bình luận | Đọc ngữ cảnh bình luận, ẩn -> `HIDDEN` và khôi phục -> `ACTIVE` qua hồ sơ kiểm duyệt (cờ Social chung giữ OFF) | `/admin/moderation/[caseId]` | `GET /api/v1/admin/catalog-social/comments/{id}`, `POST /moderation-cases/{id}/hide-content`, `/restore-content` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminDeferredNineWritesIntegrationTest`: xác minh ẩn & khôi phục bình luận trên DB dùng một lần |
| I06 | Kiểm duyệt đánh giá | Theo dõi hồ sơ báo cáo đánh giá và công cụ dựng lại điểm đánh giá | `/admin/moderation` + `/admin/settings` | `GET /api/v1/admin/moderation-cases` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| I07* | Khiếu nại gắn đơn hàng* | Tiếp nhận, đối chiếu thời hạn `/policies/returns`, phản hồi và chốt kết quả khiếu nại đơn thật | `/admin/support` + `/orders/[id]` + `/seller/support` | `/api/v1/me/support-cases`, `/merchants/{id}/support-cases`, `/admin/support-cases/*` | `REAL_WRITE_VERIFIED` | `LOCKED_IMPLEMENT (POL-03)` | `AdminPhase05IntegrationTest` + `qa:phase05:e2e` (`12/12 PASS`) |
| I08 | Lịch sử xử lý vi phạm | Xem lịch sử hành động trên từng hồ sơ kiểm duyệt và trong Nhật ký kiểm toán | `/admin/moderation/[caseId]` + `/admin/audit` | `GET /api/v1/admin/moderation-cases/{caseId}`, `/audit-logs` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteC/E`) |

## J — Khu vực & Vận chuyển (7)

| ID | Chức năng | Thao tác người dùng thực hiện được | Route / Tab / Action | API Endpoint | Impl Status | Policy Gate | Bằng chứng kiểm tra hành vi |
|---|---|---|---|---|---|---|---|
| J01 | Quản lý tỉnh thành / vùng | Xem cây địa bàn phân cấp trên hệ thống | `/admin/zones` | `GET /api/v1/admin/location-areas` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| J02 | Quản lý địa bàn | Tạo mới, cập nhật và bật/tắt trạng thái địa bàn kèm audit (có alias `/admin/locations`) | `/admin/zones` + `/admin/locations` | `POST/PUT /api/v1/admin/location-areas`, `PATCH /{id}/status` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminDeferredNineWritesIntegrationTest`: RBAC 403 non-admin, tạo `201` -> sửa `200` -> đổi `INACTIVE` trên DB dùng một lần |
| J03 | Phạm vi phục vụ | Xem KPI độ phủ địa bàn và phạm vi nhu cầu tìm mua | `/admin/zones` + `/admin/needs` | `GET /api/v1/admin/location-areas`, `/need-requests` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| J04 | Khu vực hoạt động cửa hàng | Xem địa bàn và năng lực tự giao/nhận tại chỗ của từng điểm bán | `/admin/shops` | `GET /api/v1/admin/shops` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| J05* | Phương thức giao hàng (nội khu/nhận tại chỗ)* | Duy trì cửa hàng tự giao nội khu & khách đến nhận; 3PL hoãn theo POL-06 | `/admin/shops` + `/orders/[id]` | `GET /api/v1/admin/shops`, `/orders/{id}` | `REAL_READ_VERIFIED` | `LOCKED_VERIFY (POL-06)` | `qa:admin:e2e` + `AdminPhase05IntegrationTest` (không có 3PL giả) |
| J06* | Phí vận chuyển cố định & thỏa thuận* | Bảo toàn `shippingFeeVnd = null` & `totalAmountVnd = null` trong API/CSV khi `NEGOTIATED`; hiển thị "Phí giao hàng đang thỏa thuận" trên Buyer/Seller/Admin | `/orders/[id]`, `/admin/reports`, `/admin/orders/[orderId]/history` | `GET /api/v1/admin/reports/operations`, `/export`, `/orders/{id}/direct-payment` | `REAL_READ_VERIFIED` | `LOCKED_VERIFY (POL-06)` | `AdminPhase05IntegrationTest` (JSON `null` + CSV trống cột phí/tổng) + `phase05-04-buyer-sees-resolution.png` |
| J07* | Theo dõi tình trạng giao hàng* | Xem dòng sự kiện giao nhận thật của đơn trên Admin & Buyer (3PL tracking hoãn theo POL-06) | `/admin/orders/[orderId]/history` + `/orders/[id]` | `GET /api/v1/admin/orders/{id}/events` | `REAL_READ_VERIFIED` | `LOCKED_VERIFY (POL-06)` | `qa:admin:e2e` (`SuiteA`: 2 sự kiện backend thật) |

## K — Chăm sóc khách hàng (7)

| ID | Chức năng | Thao tác người dùng thực hiện được | Route / Tab / Action | API Endpoint | Impl Status | Policy Gate | Bằng chứng kiểm tra hành vi |
|---|---|---|---|---|---|---|---|
| K01 | Trung tâm hỗ trợ CSKH | Xem KPI hồ sơ khiếu nại, số hồ sơ thiếu mốc thời gian cần xem thủ công và danh sách xử lý thật (nhóm `SUPPORT` / `SYSTEM_ADMIN`) | `/admin/support` | `GET /api/v1/admin/support-cases` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminPhase05IntegrationTest` + `qa:phase05:e2e` (mobile 390px dark & desktop) |
| K02 | Danh sách yêu cầu hỗ trợ | Tìm kiếm theo mã hồ sơ/mã đơn/tiêu đề và lọc theo trạng thái thật | `/admin/support` | `GET /api/v1/admin/support-cases?status=&q=` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminPhase05IntegrationTest` + `qa:phase05:e2e` |
| K03 | Chi tiết hồ sơ & ghi chú nội bộ | Xem trao đổi chung, thêm ghi chú nội bộ ẩn khỏi Buyer/Seller, gửi phản hồi công khai và chốt kết quả | `/admin/support` (Case Sheet) | `GET /api/v1/admin/support-cases/{id}`, `POST /messages`, `/resolve` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminPhase05IntegrationTest` + `qa:phase05:e2e` (`19/19 PASS`: `SUPPORT`-only thêm ghi chú nội bộ, Re-login Buyer & Seller không thấy ở DOM lẫn API) |
| K04 | Hàng đợi xử lý | Chuyển trạng thái theo vòng đời `WAITING_SELLER -> SELLER_RESPONDED -> IN_REVIEW -> RESOLVED/CLOSED` | `/admin/support` | `POST /api/v1/admin/support-cases/{id}/*` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminPhase05IntegrationTest` + `qa:phase05:e2e` |
| K05 | Khiếu nại khách hàng | Liên kết trực tiếp với đơn thật, đánh giá thời hạn 4 nhóm `/policies/returns`, ghi nhận hoàn trực tiếp 2 mốc | `/orders/[id]`, `/seller/support`, `/admin/support` | `/api/v1/me/support-cases`, `/merchants/{id}/support-cases`, `/admin/support-cases` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminPhase05IntegrationTest` + `qa:phase05:e2e` |
| K06 | Câu hỏi thường gặp (FAQ) | CRUD FAQ trong `/admin/support` và hiển thị trực tiếp cho người dùng tại `/policies/returns` | `/admin/support` (Tab FAQ) + `/policies/returns` | `GET /api/v1/support/faqs`, `GET/POST/PUT/DELETE /api/v1/admin/support/faqs` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminPhase05IntegrationTest` (tạo -> public đọc thấy -> xóa) + `qa:phase05:e2e` |
| K07 | Mẫu phản hồi CSKH | CRUD mẫu phản hồi trong `/admin/support` và chèn 1 chạm khi trả lời hồ sơ | `/admin/support` (Tab Mẫu phản hồi) | `GET/POST/PUT/DELETE /api/v1/admin/support/canned-replies` | `REAL_WRITE_VERIFIED` | `NONE` | `qa:phase05:e2e` (`phase05-03-cskh-resolved-case.png` hiển thị 3 nút chèn mẫu thật từ DB) |

## L — Quản lý nội dung Storefront (7)

| ID | Chức năng | Thao tác người dùng thực hiện được | Route / Tab / Action | API Endpoint | Impl Status | Policy Gate | Bằng chứng kiểm tra hành vi |
|---|---|---|---|---|---|---|---|
| L01 | Trang chủ CMS | Quản lý trạng thái & nội dung các khối Storefront thật trong DB với `If-Match` | `/admin/storefront-cms` + `/` | `GET /api/v1/admin/storefront-cms`, `GET /api/v1/storefront/cms` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminPhase05IntegrationTest` + `qa:phase05:e2e` (`19/19 PASS`: toàn bộ 4 block & SEO kiểm chứng live và khôi phục) |
| L02 | Hero & Banner CMS | Lưu cấu hình khối `HERO_TOP` có `If-Match` & audit; hiển thị live tiêu đề/phụ đề/CTA trong Hero Warm Ivory v2 trên `/` | `/admin/storefront-cms` (`HERO_TOP`) + `/` | `PUT /api/v1/admin/storefront-cms/blocks/HERO_TOP` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminPhase05IntegrationTest` + `qa:phase05:e2e` (`PublicCMS :: HERO_TOP` live DOM trên `/` + khôi phục sạch, giữ nguyên Warm Ivory Hero v2) |
| L03 | Menu điều hướng | Điều hướng tới `/admin/categories` để quản lý cây danh mục thật hiển thị trên menu | `/admin/storefront-cms` -> `/admin/categories` | `GET/POST/PUT/DELETE /api/v1/admin/categories` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteC/E`) |
| L04 | Trang nội dung & Chính sách | Mở trực tiếp 4 trang chính sách thật (`/policies/*`), khối ghi chú `POLICY_RETURNS_NOTE` live và FAQ công khai | `/admin/storefront-cms` + `/policies/returns` | `GET /api/v1/support/faqs`, `GET /api/v1/storefront/cms` | `REAL_READ_VERIFIED` | `NONE` | `qa:phase05:e2e` (`PublicCMS :: POLICY_RETURNS_NOTE` + FAQ live trên `/policies/returns` và khôi phục sạch) |
| L05 | Thông báo toàn sàn | Bật/tắt & cập nhật khối `SITE_NOTICE` với `If-Match`; hiển thị banner thật trên trang chủ `/` khi bật | `/admin/storefront-cms` (`SITE_NOTICE`) + `/` | `PUT /api/v1/admin/storefront-cms/blocks/SITE_NOTICE`, `GET /api/v1/storefront/cms` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminPhase05IntegrationTest` (`428/200/409`) + `qa:phase05:e2e` (`PublicCMS :: SITE_NOTICE` live trên `/` + khôi phục sạch) |
| L06 | Nội dung nổi bật | Cập nhật khối `HOME_COLLECTION` thật trong DB với `If-Match` và hiển thị live trên `/` | `/admin/storefront-cms` (`HOME_COLLECTION`) + `/` | `PUT /api/v1/admin/storefront-cms/blocks/HOME_COLLECTION` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminPhase05IntegrationTest` + `qa:phase05:e2e` (`PublicCMS :: HOME_COLLECTION` live trên `/` + khôi phục sạch) |
| L07 | Cấu hình SEO | Cập nhật cấu hình SEO (`siteTitle`, `metaDescription`, `ogTitle`, `ogDescription`, `canonicalBaseUrl`) với `If-Match` và xuất ra `<head>` công khai qua `generateMetadata()` | `/admin/storefront-cms` (Tab SEO) + `layout.tsx` | `PUT /api/v1/admin/storefront-cms/seo` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminPhase05IntegrationTest` + `qa:phase05:e2e` (`PublicCMS :: SEO` xác minh `<title>`, `meta[name="description"]`, `og:title`, `og:description`, `canonical` trên `/` + khôi phục sạch) |

## M — Nhân sự & Phân quyền (6)

| ID | Chức năng | Thao tác người dùng thực hiện được | Route / Tab / Action | API Endpoint | Impl Status | Policy Gate | Bằng chứng kiểm tra hành vi |
|---|---|---|---|---|---|---|---|
| M01 | Tài khoản quản trị | Xem danh sách tài khoản quản trị & nhóm quyền hiệu lực từ backend (chỉ `SYSTEM_ADMIN`; chặn `403` với `SUPPORT`/nhóm khác) | `/admin/access` | `GET /api/v1/admin/access/groups` | `REAL_READ_VERIFIED` | `NONE` | `AdminPhase05IntegrationTest` + `qa:phase05:e2e` (`SUPPORT`-only nhận `403` trên `GET/PUT /access/groups`, Admin `200`) |
| M02 | 4 nhóm quyền cố định | Xem định nghĩa 4 nhóm cố định (`SYSTEM_ADMIN`, `MODERATION`, `FINANCE`, `SUPPORT`); thực thi thực sự tại backend; hoãn trình tạo vai trò tùy ý | `/admin/access` | `GET /api/v1/admin/access/definitions`, `PUT /groups/{userId}` | `REAL_WRITE_VERIFIED` | `LOCKED_IMPLEMENT (POL-05)` | `AdminPhase05IntegrationTest`: chứng minh `SUPPORT` bị chặn `403` ở `finance-access`/`moderation`/`settings`, `MODERATION` bị chặn ở `support`/`billing`, `FINANCE` bị chặn ở `moderation`/`support` |
| M03 | Ma trận quyền hạn cố định | Gán/cập nhật nhóm quyền cố định kèm lý do audit từ `/admin/access` | `/admin/access` | `PUT/DELETE /api/v1/admin/access/groups/{userId}` | `REAL_WRITE_VERIFIED` | `LOCKED_IMPLEMENT (POL-05)` | `AdminPhase05IntegrationTest`: xác minh 3 bản ghi audit `ADMIN_GROUPS_UPDATED` |
| M04* | Nhóm vận hành & finance-access* | Phân công 4 nhóm vận hành cố định + tái sử dụng `billing_finance_permissions` cho Billing | `/admin/access` + `/admin/billing` | `GET/PUT /api/v1/admin/access/groups`, `/api/v1/admin/billing/finance-access` | `REAL_WRITE_VERIFIED` | `LOCKED_IMPLEMENT (POL-05)` | `AdminPhase05IntegrationTest` + `BillingFinanceAccessPolicyTest` (`4/4 PASS`) |
| M05 | Phiên đăng nhập | Xác thực phiên HttpOnly JWT, kiểm tra `/api/v1/admin/access/me`, chặn `403` thật bằng `forbidden()` | `/admin/access` + `/admin/layout.tsx` | `GET /api/v1/me`, `GET /api/v1/admin/access/me` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteD`: 4 vai trò Anonymous/Buyer/Seller/Admin) |
| M06 | Lịch sử truy cập & phân quyền | Xem nhật ký kiểm toán thay đổi nhóm quyền, xử lý khiếu nại và bảo mật | `/admin/audit` | `GET /api/v1/admin/audit-logs` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteC`) + `AdminPhase05IntegrationTest` |

## N — Quản trị hệ thống (9)

| ID | Chức năng | Thao tác người dùng thực hiện được | Route / Tab / Action | API Endpoint | Impl Status | Policy Gate | Bằng chứng kiểm tra hành vi |
|---|---|---|---|---|---|---|---|
| N01 | Cấu hình chung | Xem và cập nhật tham số hệ thống với `If-Match` ETag trên bảng `system_settings` & lịch sử | `/admin/settings` | `GET/PATCH /api/v1/admin/settings/{key}` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminDeferredNineWritesIntegrationTest`: tạo override (`201` + `ETag`) -> cập nhật `If-Match` (`200`, giá trị `30`) trên DB dùng một lần |
| N02 | Cấu hình thanh toán | Xem các khóa `billing.*` từ `/admin/settings` (giữ toàn bộ cờ thanh toán OFF theo `AGENTS.md`) | `/admin/settings` + `/admin/billing` | `GET /api/v1/admin/settings` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| N03 | Cấu hình email | Xem trạng thái tích hợp email đã che bí mật (không mở ghi SMTP trực tuyến) | `/admin/system-health` | Chỉ hiển thị trạng thái che bí mật | `MOCK_DEV` | `NONE` | `qa:admin:e2e` (`SuiteE`), 0 lộ secret |
| N04 | Cấu hình thông báo | Xem các khóa nhắc nhở `reminder_*` từ `/admin/settings` | `/admin/settings` | `GET /api/v1/admin/settings` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`) |
| N05 | Feature Flags | Xem trạng thái cờ tính năng (giữ OFF các cờ Social/video/money/release/reconciliation/enforcement) | `/admin/settings` | `GET /api/v1/admin/settings` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`), tuân thủ `AGENTS.md` |
| N06 | Chế độ bảo trì | Chạy dựng lại điểm đánh giá & uy tín kèm `Idempotency-Key` & `X-Admin-Reason` (chỉ bật trong test dùng một lần) | `/admin/settings` | `POST /api/v1/admin/maintenance/ratings/rebuild`, `/reputation/rebuild` | `REAL_WRITE_VERIFIED` | `NONE` | `AdminDeferredNineWritesIntegrationTest`: test cả 2 endpoint + idempotency replay `200` trên DB dùng một lần; cờ local runtime vẫn giữ OFF |
| N07 | Tích hợp dịch vụ | Xem trạng thái tích hợp hạ tầng dạng read-only đã che khóa bí mật | `/admin/system-health` | Read-only integration panel | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`), 0 lộ secret |
| N08 | Nhật ký kiểm toán | Xem bảng nhật ký kiểm toán bất biến & Sheet JSON metadata | `/admin/audit` | `GET /api/v1/admin/audit-logs` | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteC/E`) |
| N09 | Trạng thái hệ thống | Chạy live same-origin probes tới 7 endpoint Admin và hiển thị độ trễ thật | `/admin/system-health` | Live `GET` probes tới 7 `/api/v1/admin/*` endpoints | `REAL_READ_VERIFIED` | `NONE` | `qa:admin:e2e` (`SuiteE`), toàn bộ probe trả `200` |
