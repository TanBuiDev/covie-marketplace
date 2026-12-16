# Local development lifecycle & single-command launcher (`pnpm dev`)

## 1. Khởi động môi trường bằng một lệnh duy nhất

Từ thư mục gốc dự án (`E:\WebApp\CoVie`), mở một terminal PowerShell và chạy:

```powershell
cd E:\WebApp\CoVie
pnpm dev
```

Lệnh này tự động điều phối toàn bộ hệ thống CoVie:
1. **Docker Desktop & Docker Engine**: Kiểm tra sự hiện diện của Docker CLI và Docker Desktop trên Windows. Nếu Docker Desktop chưa chạy, launcher sẽ tự động khởi động ứng dụng và đợi Docker Engine sẵn sàng. Nếu đã chạy, Docker được tái sử dụng ngay lập tức mà không mở thêm tiến trình trùng lặp.
2. **Container Infrastructure**: Kiểm tra trạng thái của PostgreSQL/PostGIS (cổng 5433), Redis (cổng 6379), MinIO (cổng 9000/9001). Nếu các container đang chạy và healthy, launcher tái sử dụng mà không recreate hoặc reset dữ liệu. Dữ liệu trên các volume `covie_restore_20261006_postgres` và `covie_restore_20261006_minio` được bảo toàn nguyên vẹn.
3. **Backend API (Spring Boot)**: Khởi động trên cổng `8081` và chờ actuator healthcheck `http://localhost:8081/actuator/health` đạt trạng thái `UP`.
4. **Frontend Web (Next.js)**: Khởi động trên cổng `3000`, bảo đảm cô lập các biến môi trường nhạy cảm (`PAYOS_*`, `COVIE_BILLING_RELEASE_APPROVED`) không bị rò rỉ sang tiến trình web con.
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
http://localhost:3000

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
- Nếu cổng 8081, 3000 hoặc 18889 bị chiếm bởi một tiến trình lạ không phải CoVie: Launcher sẽ báo lỗi rõ ràng kèm PID và tên tiến trình, từ chối khởi động để tránh ghi đè hoặc hành vi không xác định.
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
2. Truy cập giao diện Web tại `http://localhost:3000`.
3. Đăng nhập tài khoản **Admin** để kiểm tra hoặc cập nhật giá gói pilot thấp nhất (ví dụ gói `SELLER_STANDARD` mức tối thiểu `10.000 VND` theo quy định của cổng thanh toán payOS).
4. Đăng nhập tài khoản **Seller** và vào trang thanh toán gói:
   `http://localhost:3000/seller/{merchantId}/billing`
5. Nhấn tạo thanh toán. Backend API sẽ tạo payment link payOS chính thức kèm mã đơn `CV...`.
6. Thực hiện quét mã QR thanh toán thử nghiệm qua ứng dụng ngân hàng.
7. Khi thanh toán thành công, payOS gửi webhook có chữ ký HMAC SHA-256 đến `https://payos-covie.builehoangtan.id.vn/api/v1/billing/webhooks/payos`.
8. Bridge chuyển tiếp an toàn webhook đến Backend API `8081`. API xác thực chữ ký, cập nhật trạng thái hóa đơn sang `PAID`, cấp quyền bán hàng (`ACTIVE`) cho Seller, ghi log kiểm toán bảo mật và outbox event.
9. Trình duyệt tự động chuyển hướng về trang hoàn tất thanh toán `http://localhost:3000/seller/billing/return`.
10. Vào trang quản trị Admin để kiểm tra bản ghi đối soát thanh toán hoàn tất.

*Lưu ý bảo mật: Tuyệt đối không lưu trữ khóa bí mật, token hay dữ liệu thẻ trong mã nguồn, tài liệu hoặc commit Git.*
