package vn.covie.admin.api;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.covie.admin.application.AdminOperationalReportService;
import vn.covie.admin.application.AdminOperationalReportService.AdminMerchantReputationRow;
import vn.covie.admin.application.AdminOperationalReportService.AdminUserReputationRow;
import vn.covie.admin.application.AdminOperationalReportService.DirectPaymentRecordResponse;
import vn.covie.admin.application.AdminOperationalReportService.OperationalReportResponse;
import vn.covie.admin.application.AdminOperationalReportService.UpdateDirectPaymentRequest;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminOperationalReportController {
    private final AdminOperationalReportService service;

    public AdminOperationalReportController(AdminOperationalReportService service) {
        this.service = service;
    }

    @GetMapping("/reports/operations")
    public ResponseEntity<OperationalReportResponse> operations(
            @RequestParam(defaultValue = "30") int days,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) UUID merchantId,
            @RequestParam(required = false) UUID locationAreaId) {
        return noStore(service.operationalReport(days, status, merchantId, locationAreaId));
    }

    @GetMapping(value = "/reports/operations/export", produces = "text/csv; charset=UTF-8")
    public ResponseEntity<byte[]> exportCsv(
            @RequestParam(defaultValue = "30") int days,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) UUID merchantId,
            @RequestParam(required = false) UUID locationAreaId) {
        String csv = service.exportOperationalReportCsv(days, status, merchantId, locationAreaId);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore().cachePrivate())
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"covie-operations-" + days + "d.csv\"")
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .body(csv.getBytes(StandardCharsets.UTF_8));
    }

    @GetMapping("/orders/{orderId}/direct-payment")
    public ResponseEntity<DirectPaymentRecordResponse> getDirectPayment(@PathVariable UUID orderId) {
        return noStore(service.getDirectPaymentRecord(orderId));
    }

    @PutMapping("/orders/{orderId}/direct-payment")
    public ResponseEntity<DirectPaymentRecordResponse> updateDirectPayment(
            @PathVariable UUID orderId,
            @RequestBody UpdateDirectPaymentRequest request) {
        return noStore(service.updateDirectPaymentRecord(orderId, request));
    }

    @GetMapping("/reputation/users")
    public ResponseEntity<List<AdminUserReputationRow>> userReputations() {
        return noStore(service.listUserReputations());
    }

    @GetMapping("/reputation/merchants")
    public ResponseEntity<List<AdminMerchantReputationRow>> merchantReputations() {
        return noStore(service.listMerchantReputations());
    }

    private static <T> ResponseEntity<T> noStore(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore().cachePrivate()).body(body);
    }
}
