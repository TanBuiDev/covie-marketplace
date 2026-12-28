# Local development lifecycle & single-command launcher (`pnpm dev`)

### Chat (V045, web-mercur)

Use separate Buyer and Seller sessions. Start from a merchant, product, order or quote on a buyer need. Open `/messages` and `/seller/messages` for the matching merchant. Owners and managers handle general inquiries. Assigned staff can access order and quote conversations for their branch. Seller unread counts are shared by the shop. The web app listens to `chat.message` on `/api/v1/me/events` and periodically refreshes while visible. Use `/admin/moderation` with MODERATION or SYSTEM_ADMIN to review reports up to the reported message. A freeze blocks both parties from sending. Use dedicated test conversations for moderation.

### Seller work center (web-mercur)

Open `http://localhost:3001/seller` as a merchant member. The work center reads `/api/v1/merchants/{merchantId}/work-items` through the web proxy. Select a queue to filter and select it again to show all. A need is counted once per eligible branch awaiting a quote. Stock warnings use tracked on-hand minus reserved quantity ≤ 5. Order and notification events on `/api/v1/me/events` trigger refresh, with a 15-second fallback while the tab is visible. Quick actions submit real commands to the configured API. Use dedicated disposable records for mutation tests.

## 1. Khởi động môi trường bằng một lệnh duy nhất

Từ thư mục gốc dự án (`E:\WebApp\CoVie`), mở một terminal PowerShell và chạy:

```powershell
cd E:\WebApp\CoVie
pnpm dev
```

Lệnh này tự động điều phối toàn bộ hệ thống CoVie:
1. **Docker Desktop & Docker Engine**: Kiểm tra sự hiện diện của Docker CLI và Docker Desktop trên Windows. Nếu Docker Desktop chưa chạy, launcher sẽ tự động khởi động ứng dụng và đợi Docker Engine sẵn sàng. Nếu đã chạy, Docker được tái sử dụng ngay lập tức mà không mở thêm tiến trình trùng lặp.
2. **Container Infrastructure**: Kiểm tra trạng thái của PostgreSQL/PostGIS (cổng 5433), Redis (cổng 6380), MinIO (cổng 9000/9001). Nếu các container đang chạy và healthy, launcher tái sử dụng mà không recreate hoặc reset dữ liệu. Dữ liệu trên các volume `covie_restore_20261006_postgres` và `covie_restore_20261006_minio` được bảo toàn nguyên vẹn.
3. **Backend API (Spring Boot)**: Khởi động trên cổng `8081` và chờ actuator healthcheck `http://localhost:8081/actuator/health` đạt trạng thái `UP`.
4. **Frontend Web (Next.js)**: Khởi động trên cổng `3001`, bảo đảm cô lập các biến môi trường nhạy cảm (`PAYOS_*`, `COVIE_BILLING_RELEASE_APPROVED`) không bị rò rỉ sang tiến trình web con.
5. **payOS Bridge**: Tự động quản lý tiến trình bridge (`.local/payos-live/bridge.mjs`) lắng nghe tại `127.0.0.1:18889`. Nếu bridge đã hoạt động hợp lệ trước đó, launcher tái sử dụng. Nếu chưa, launcher tự khởi động và giám sát (tự động khởi động lại tối đa 3 lần nếu xảy ra sự cố đột ngột).
6. **Cloudflare Tunnel**: Sau khi bridge báo `READY`, watchdog khởi động Windows Service `Cloudflared` nếu đang `Stopped`. Launcher chờ hữu hạn để service chuyển sang `Running`, rồi kiểm tra route HTTPS `https://payos-covie.builehoangtan.id.vn/seller/billing/return` trả mã chuyển hướng 302 về web local. Nếu service đã chạy, launcher dùng lại và để service tiếp tục chạy khi phiên kết thúc.
7. **HTTPS Webhook & Chữ ký mật**: Tự động gửi probe kiểm tra chữ ký không hợp lệ đến `https://payos-covie.builehoangtan.id.vn/api/v1/billing/webhooks/payos`. Khi nhận về `HTTP 401 Unauthorized`, chứng minh đường truyền xuyên suốt: Cloudflare Tunnel → Bridge local → Backend API → Thuật toán xác thực chữ ký số bằng `PAYOS_CHECKSUM_KEY` đang hoạt động an toàn.
8. **Dev Status Dashboard**: Hiển thị bảng tổng hợp trạng thái trực quan và dễ theo dõi.

---

## 2. Dev Status Dashboard

Sau khi hoàn tất khởi động, bảng trạng thái hiển thị:

```text
========================================
           CoVie DEV STATUS
========================================
Docker Desktop      READY
Docker Engine       READY
PostgreSQL          READY
Redis               READY
MinIO               READY
Backend API         READY
Frontend Web        READY
payOS Bridge        READY
Cloudflare Tunnel   READY
Webhook HTTPS       READY
Real Payment        DISABLED
========================================

Web:
http://localhost:3001

payOS Webhook Host:
https://payos-covie.builehoangtan.id.vn

CoVie development environment is ready.
========================================
```

*Lưu ý: Các trạng thái phản ánh kiểm tra thực tế tại thời điểm khởi động, tuyệt đối không hardcode.*

---

## 3. Quản lý tiến trình và tắt ứng dụng an toàn

- **Ctrl+C, lỗi launcher hoặc đóng terminal bằng nút X** đều dùng cùng luồng dọn dẹp cho API, web, bridge và Cloudflared do phiên khởi động. Watchdog dùng mã phiên trong `.local/dev/session.json` để dọn dẹp sau khi terminal biến mất, kể cả khi Cloudflared đang ở `StartPending`. Docker Desktop và các container dữ liệu tiếp tục chạy.
- **`pnpm dev:stop` từ terminal khác** dừng các thành phần do phiên quản lý và dùng `docker compose stop` với các tệp Compose hiện có. Các container và volume dữ liệu được giữ lại.

### Cấu hình Cloudflared trên Windows một lần

Sau khi xác minh launcher, mở **PowerShell bằng Run as Administrator** và chuyển service sang chế độ khởi động theo yêu cầu:

```powershell
Set-Service -Name Cloudflared -StartupType Manual
Get-Service -Name Cloudflared | Select-Object Name, Status, StartType
```

Lệnh này chỉ đổi chế độ khởi động. Nếu service đang chạy và bạn muốn phiên kế tiếp quản lý nó, hãy chạy `Stop-Service -Name Cloudflared` khi tunnel đang rảnh, rồi chạy `pnpm dev`. Launcher dùng service đã cài cùng cấu hình tunnel và quyền tệp token hiện có.

Tài khoản chạy `pnpm dev`, watchdog và `pnpm dev:stop` cần quyền đọc cấu hình, truy vấn trạng thái, start và stop service `Cloudflared`. Dùng PowerShell Administrator nếu tài khoản thường chưa được cấp các quyền đó trên service.

Để khôi phục tự khởi động cùng Windows, chạy trong PowerShell Administrator:

```powershell
Set-Service -Name Cloudflared -StartupType Automatic
```

### Kiểm thử launcher trên Windows

Chạy từ thư mục gốc dự án. Các bài kiểm tra dùng fixture cho Windows Service, Docker và payOS. Bài kiểm tra bridge dùng HTTP trên loopback.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/tests/dev-script.test.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/tests/dev-lifecycle.test.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/tests/dev-cloudflared-lifecycle.test.ps1
```

---

## 4. Xử lý sự cố thường gặp (Troubleshooting)

### A. Xung đột cổng (Port conflicts)
- Nếu cổng 8081, 3001 hoặc 18889 bị chiếm bởi một tiến trình lạ không phải CoVie: Launcher sẽ báo lỗi rõ ràng kèm PID và tên tiến trình, từ chối khởi động để tránh ghi đè hoặc hành vi không xác định.
- Cách xử lý: Kiểm tra tiến trình bằng `Get-NetTCPConnection -LocalPort <port>` và tắt tiến trình không liên quan trước khi chạy lại `pnpm dev`.

### B. Docker Engine bị lỗi hoặc khởi động chậm
- Nếu Docker Desktop chưa bật hoặc WSL2 mất kết nối, launcher sẽ chờ tối đa 90 giây (polling `docker info`).
- Nếu hết thời gian mà Docker Engine chưa sẵn sàng, launcher dừng với thông báo lỗi rõ ràng. Hãy kiểm tra trạng thái WSL (`wsl --status`) hoặc khởi động lại Docker Desktop qua Start Menu.

### C. Webhook trả HTTP 502 qua Cloudflare Tunnel
- Nguyên nhân: Cloudflare Tunnel Windows Service đang chạy nhưng upstream bridge (`127.0.0.1:18889`) chưa khởi động hoặc gặp sự cố.
- Khắc phục: `pnpm dev` tự động khởi động và giám sát bridge. Nếu bridge bị chiếm bởi tiến trình khác, launcher sẽ cảnh báo. Nếu cần kiểm tra thủ công, xem file log tại `.local/dev/bridge.log` và `.local/dev/bridge.error.log`.

### D. Cloudflare Tunnel không sẵn sàng

- `NOT_INSTALLED` cho biết máy chưa có Windows Service `Cloudflared`. `SERVICE_DISABLED` cho biết service đang bị vô hiệu hóa. `SERVICE_QUERY_FAILED` hoặc `START_ACCESS_DENIED` cho biết cần kiểm tra quyền truy vấn hoặc start service.
- `START_TIMEOUT` cho biết service chưa đạt `Running` trong thời gian chờ sau khi gửi lệnh start. `START_REQUEST_TIMEOUT` cho biết launcher chưa nhận được kết quả từ watchdog. Kiểm tra trạng thái service và `.local/dev/watchdog.log`, `.local/dev/watchdog.error.log`.
- Khi tunnel không sẵn sàng, API và web local vẫn chạy. Kiểm tra trạng thái service bằng:
  ```powershell
  Get-Service -Name Cloudflared
  ```
- Nếu dọn dẹp báo `STOP_ACCESS_DENIED` hoặc `STOP_TIMEOUT`, trạng thái phiên được giữ lại. Chạy lại `pnpm dev:stop` trong terminal có quyền stop service sau khi kiểm tra trạng thái Cloudflared. Với trường hợp đóng terminal, thông báo dọn dẹp nằm trong log của watchdog.

---

## 5. Hướng dẫn nghiệm thu thanh toán payOS (Pilot Payment Flow)

Hệ thống được thiết kế theo luồng chuẩn:
**Admin cấu hình giá → Seller nhận báo giá → payOS Checkout → Webhook ký số → Hóa đơn PAID → Cấp quyền Entitlement → Đối soát (Reconciliation)**

### Các bước thực hiện nghiệm thu thủ công:
1. Khởi động môi trường bằng `pnpm dev` và đảm bảo bảng trạng thái đạt `Real Payment: READY (PILOT)`.
2. Truy cập giao diện Web tại `http://localhost:3001`.
3. Đăng nhập tài khoản **Admin** để kiểm tra hoặc cập nhật giá gói pilot thấp nhất (ví dụ gói `SELLER_STANDARD` mức tối thiểu `10.000 VND` theo quy định của cổng thanh toán payOS).
4. Đăng nhập tài khoản **Seller** và vào trang thanh toán gói:
   `http://localhost:3001/seller/{merchantId}/billing`
5. Nhấn tạo thanh toán. Backend API sẽ tạo payment link payOS chính thức kèm mã đơn `CV...`.
6. Thực hiện quét mã QR thanh toán thử nghiệm qua ứng dụng ngân hàng.
7. Khi thanh toán thành công, payOS gửi webhook có chữ ký HMAC SHA-256 đến `https://payos-covie.builehoangtan.id.vn/api/v1/billing/webhooks/payos`.
8. Bridge chuyển tiếp an toàn webhook đến Backend API `8081`. API xác thực chữ ký, cập nhật trạng thái hóa đơn sang `PAID`, cấp quyền bán hàng (`ACTIVE`) cho Seller, ghi log kiểm toán bảo mật và outbox event.
9. Trình duyệt tự động chuyển hướng về trang hoàn tất thanh toán `http://localhost:3001/seller/billing/return`.
10. Vào trang quản trị Admin để kiểm tra bản ghi đối soát thanh toán hoàn tất.

*Lưu ý bảo mật: Tuyệt đối không lưu trữ khóa bí mật, token hay dữ liệu thẻ trong mã nguồn, tài liệu hoặc commit Git.*

### Seller catalog and contact management

Use /seller/settings for store-wide phone, Zalo and Messenger links. The public checkbox controls storefront visibility. Use /seller/catalog/new to create variants together with their branch offers. On the edit page, save basic fields and photo order together. Save SKU and branch prices in their respective forms. Use /seller/inventory for stock quantities. Changing photos can trigger moderation.

Upload up to ten JPEG, PNG or WebP files (10 MB each). The first photo is the cover. For a local smoke test use public/studio/item-cleaning.jpg and public/studio/item-fruits.jpg in apps/web-mercur. Some legacy studio files with .png names contain JPEG data. Verify the file type when an upload fails.

Keep MinIO private. Buyer images use /api/v1/catalog/items/{itemId}/images/{imageId}. Seller previews use /api/v1/merchants/{merchantId}/catalog-items/{itemId}/images/{imageId}. A draft or archived item must return 404 on the public route. The merchant route requires authenticated access to that item. Before saving, the uploader previews verified files locally. Products without photos show a labeled illustration on the detail page.

### Phase 03 buyer shopping (V046)

On the home page, recent views store up to 24 item IDs locally per account or guest. The catalog rechecks visibility on load. Use “Xóa lịch sử” to clear the list. /account/feed sorts items from followed shops by creation date, 12 per page. Product pages group in-stock suggestions by repeated pairs (two or more distinct completed orders), same shop and matching category, in that priority order without duplicates.

Favorite an item to monitor it. Every 30 seconds the API compares the lowest advertised price and whether any active offer has stock after reservations, across all branches. The foreground storefront polls every 30 seconds. /account/favorites shows the latest change and lets the buyer acknowledge it. These are in-app updates. Brief changes between samples can be missed. Removing a favorite also removes its observation.

For a closed order, “Mua lại” checks the original branch and variant, shows current prices and asks before adding available lines to the cart. Checkout revalidates stock. Services reopen the original item for scheduling. Order progress refreshes every 15 seconds while visible. No payment or order is created by the repeat action.

### Phase 04 nearby search

Open /nearby from the home page, mobile menu or header search. Browser geolocation needs localhost or HTTPS and permission. Position is scoped to the search page. Select an area, click the map, or sign in to use a saved address. The API accepts coordinates or a saved address ID owned by the caller. Only saved addresses supply an administrative area ID for area-based delivery checks. The map loads Leaflet and third-party OpenStreetMap tiles. The list and filters still work when tiles fail.

GET /api/v1/catalog/nearby uses PostGIS straight-line distance. The UI defaults to 20 km and shows at most 24 direct matches per group. PostgreSQL unaccent and pg_trgm provide accent folding and typo candidates. A shop result represents one branch. For each item, the nearest matching branch supplies the price and the detail link carries its location ID. SHOP exceptions take precedence over weekly local hours. Delivery means enabled product delivery with matching active coverage, excluding pickup-only offers and services. Checkout still validates fulfillment.

Search history stores up to eight terms per browser profile and account or guest. Clear it by focusing an empty search field and selecting “Xóa lịch sử”. The API uses existing schema V046. Run BuyerEngagementIntegrationTest for the accent, typo, location, hours, visibility and delivery cases.

### Phase 05 — Đặt lịch dịch vụ (V047)

- Mở /seller/calendar, chọn chi nhánh đang hoạt động có bật dịch vụ. Người có quyền quản lý giờ mở cửa thiết lập các ca trong tuần, thời lượng 15–480 phút và 1–100 khách mỗi khung. Gợi ý ban đầu 08:00–17:00 thứ hai đến thứ bảy, 60 phút, một khách. Giờ chỉ có hiệu lực sau khi lưu. Các ca cập nhật giờ SHOP công khai, giữ giờ lấy hàng và giao hàng. Ngoại lệ ngày cụ thể ưu tiên hơn lịch tuần.
- Chọn dịch vụ của đúng chi nhánh. Cửa hàng chưa lưu quy tắc vẫn nhận yêu cầu không hẹn giờ. Sau khi lưu, đơn dịch vụ mới bắt buộc có giờ. Chọn từ hôm nay tới 90 ngày tiếp theo. Mỗi đơn chiếm một chỗ cho một lượt, kể cả đơn chứa nhiều mục. Chỗ được kiểm tra và giữ khi tạo đơn. Chọn trên trang dịch vụ hoặc trong giỏ không giữ chỗ.
- Seller xem ngày hoặc tuần, phân công, xác nhận hoặc vào chi tiết đơn để hủy theo quy trình hiện hành. Đơn chờ xác nhận, đã xác nhận và chờ xử lý hủy vẫn chiếm chỗ. Khách có thể sửa giờ trực tiếp trước xác nhận. Đề xuất khác cần bên nhận đồng ý, hệ thống kiểm tra lại giờ trước khi chuyển. Lịch cũ giữ nguyên trong lúc chờ. Nhân viên và khách không thể có hai lịch hiệu lực giao nhau, kể cả khác chi nhánh.
- Tác vụ mỗi phút gửi thông báo trong ứng dụng cho khách và người xử lý đơn khi còn tối đa 60 phút trước lịch đã xác nhận. Đổi giờ thành công cho phép nhắc lại theo lịch mới. Không gửi SMS hoặc push ngoài ứng dụng.
- Kiểm tra đồng thời trên PostgreSQL dùng OrderSnapshotImmutabilityIntegrationTest.twoCustomersCannotCommitTheLastSlotTogether với hai người mua và một chỗ. Không cần ghi dữ liệu thử vào cửa hàng đang dùng.

### Phase 06 — Trang cửa hàng (V048)

- Dùng trình khởi chạy của dự án để SDK S3 nhận biến môi trường MinIO từ tiến trình. Chỉ nhập tệp cấu hình vào Spring không đủ cho SDK. Không ghi thông tin xác thực hoặc đường dẫn tải lên có chữ ký vào nhật ký.
- Trong /seller/settings, sửa tên và giới thiệu ở “Hồ sơ cửa hàng”. Phần “Giao diện cửa hàng” có nút lưu riêng cho ảnh bìa, logo đại diện, màu chủ đạo, tối đa 8 mặt hàng nổi bật và 8 bộ sưu tập, mỗi bộ từ 1 đến 24 mặt hàng. Cần quyền EDIT_PROFILE. Mặt hàng phải thuộc cửa hàng. Cửa hàng có thể sắp xếp sản phẩm trong mỗi nhóm. Khi lưu xung đột phiên bản, tải lại dữ liệu mới nhất trước khi sửa.
- /seller/locations → Giờ mở cửa quản lý nhiều ca theo ngày. Thay đổi giờ SHOP ở đây không tự bật yêu cầu đặt lịch, giữ lại các ca nhận hàng và giao hàng. Với chi nhánh đã bật đặt lịch, thay đổi giờ cũng thay đổi các khung dịch vụ khả dụng. Giờ ngoại lệ của ngày hiện tại được ưu tiên.
- /sellers/[id] hiển thị tỷ lệ hội thoại mới có trả lời trong số các hội thoại có tin nhắn đầu tiên từ khách trong 30 ngày qua. Thời gian phản hồi trung bình tính từ tin khách đầu tiên đến tin đầu tiên sau đó của người bán, chỉ với hội thoại đã trả lời, kể cả ngoài giờ làm việc. Không có hội thoại thì ẩn tỷ lệ.
- Chia sẻ dùng liên kết /sellers/[id] trên tên miền hiện tại. QR được tạo tại trình duyệt và tải xuống dạng PNG. Mã tạo trên localhost chỉ phù hợp kiểm tra trên máy chạy web.

### Phase 07 — Thông báo và PWA (V049)

- Chạy pnpm dev ở thư mục gốc. Trình khởi chạy chuẩn bị khóa VAPID phát triển dùng lại giữa các lần khởi động. Khi tự chạy Maven, chạy node scripts/prepare-dev-push.mjs từ thư mục gốc trước rồi chạy API với profile local từ apps/api. Không sao chép khóa phát triển sang máy chủ. Không ghi URL đăng ký nhận thông báo, khóa hoặc mã xác thực vào log.
- Bên ngoài profile local, cấu hình COVIE_PUSH_KEY_FILE trỏ tới tệp JWK riêng P-256 và COVIE_PUSH_SUBJECT là địa chỉ liên hệ mailto hoặc HTTPS hợp lệ. Không có cấu hình thì Web Push tắt và hộp thư vẫn hoạt động. Dùng chung khóa ổn định giữa các máy chủ. Sau khi đổi khóa cần đăng ký thiết bị lại.
- Mở /install từ menu di động. Dùng HTTPS khi mở từ điện thoại. localhost trên máy chạy web dùng được cho kiểm tra riêng. Trên iPhone dùng Safari, Chia sẻ, Thêm vào màn hình chính, mở từ biểu tượng mới. Không cần tạo tài khoản để xem hướng dẫn cài đặt.
- Mở /me/notifications hoặc /seller/notices, đăng nhập và chọn Bật thông báo. Quyền chỉ được hỏi khi bấm nút. Gửi thử chỉ nhắm tới thiết bị của phiên hiện tại, tối đa một lần trong 30 giây mỗi người dùng. Việc dịch vụ nhận yêu cầu chưa đảm bảo hệ điều hành đã hiển thị. Sau khi đăng xuất hoặc thu hồi phiên, đăng nhập và bật lại. Tùy chọn năm nhóm áp dụng cho tất cả thiết bị của tài khoản. Tắt một nhóm vẫn giữ lịch sử trong ứng dụng.
- Thiết bị nhận tín hiệu Web Push không kèm nội dung. Service worker đọc loại thông báo mới nhất qua phiên CoVie hợp lệ và hiển thị nhãn tiếng Việt. Khi không lấy được loại, chỉ hiện lời nhắc mở CoVie. Nhiều sự kiện đến sát nhau có thể được gộp trên màn hình khóa. Hộp thư giữ từng mục. Máy chủ bỏ qua phiên hết hạn, mục đã đọc và nhóm đã tắt, dọn đăng ký trả 404/410, thử lại có giới hạn khi lỗi mạng, 429 hoặc 5xx.
- Chế độ ngoại tuyến chỉ lưu trang dự phòng và biểu tượng, không lưu trang cá nhân hay API. Sau lần mở trực tuyến đầu tiên, ngắt mạng rồi tải lại một trang để kiểm tra. Không xếp hàng tạo đơn, gửi tin hay thanh toán ngoại tuyến.

## Phase 09 · Merchant promotions sandbox

The normal runtime retains POL-04 merchant drafts and a zero platform budget. For a local exercise on the isolated CoVie development database, set `$env:COVIE_GROWTH_SANDBOX='true'` in the launch shell before starting a fresh local API. An already running JVM will retain its previous setting. Restart with the variable removed to disable launches, stop commands, discovery and new discounts. Stored order evidence stays readable. Stop test campaigns first to prevent still-valid windows resuming on the next opt-in. Staging and prod profiles always block the sandbox.

To preview styled product cards without altering any existing merchant or database, run
cd apps/api and ./mvnw.cmd -Dtest=LocalPromotionPreviewTest -Dcovie.test.promotions-preview=true test.
This opt-in test starts an isolated PostGIS Testcontainer and an HTTP API bound to
127.0.0.1 only. Read target/promotion-preview/ready.txt for its URL and demo merchant
ID; point a separate local storefront at that URL with COVIE_API_INTERNAL_URL.
Three clearly labelled DEMO sales use existing UI fixture produce/fruit/rice
names, temporary test prices/discounts, and existing studio image fallbacks.
Create target/promotion-preview/done when finished; the test otherwise stops
automatically after five minutes and Testcontainers removes the fixture database.
Do not use these sample prices as real merchant offers.

The public deal feed keeps its previous terms and adds product/variant/location
cards and server timestamps. Active eligible one-unit SALE estimates are computed
from the same merchant-funded rules as checkout. Catalog listings retain original
prices and pagination counts; checkout applies and revalidates the actual discount.
To publish real merchant promotions, a separate policy/release review and
merchant-authorized campaign pricing/timing are required; the sandbox switch does
not authorize either staging or production activation.

1. In /seller/promotions create a merchant-funded draft. Select the draft, conditions and end time (Vietnam time). Launch takes a fixed copy. Deleting the draft does not stop the copy. Use the explicit stop action in the report.
2. Open /deals or follow the shop link. Preview a cart from the same shop on /checkout. A valid entered voucher overrides automatic selection. Otherwise the largest single saving wins, then earliest expiry. Gross merchandise value determines thresholds. Negotiated need quotes are excluded.
3. Scheduled sales may target products. Combo discounts apply once to one lowest-priced unit per selected item. Bulk thresholds count variants together per product. Free delivery waives only a known positive fee. A negotiated fee stays unknown. Returning buyers need a completed order at the same shop.
4. The order preserves the original price and savings. Reports count attributed orders by status. Only completed orders contribute merchandise revenue after discounts (excluding delivery) and merchant cost (item plus shipping discounts). These are operational totals without refund adjustments or marketing attribution.

No Social Commerce, payment, billing or platform-funded promotion flags are needed.

## Phase 10 · Mercur runtime

Follow [the release guide](phase-10.md) for isolated web installation, Google OAuth on port 3001, readiness checks and the disposable restore drill. Use `pnpm legacy:dev` for the frozen web on 3000. Grafana uses loopback 3100.
