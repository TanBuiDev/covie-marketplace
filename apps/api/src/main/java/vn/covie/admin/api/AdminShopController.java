package vn.covie.admin.api;

import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import vn.covie.admin.api.dto.AdminPageResponse;
import vn.covie.admin.api.dto.AdminShopDetailResponse;
import vn.covie.admin.api.dto.AdminShopSummaryResponse;
import vn.covie.admin.application.AdminShopReadService;
import vn.covie.admin.security.AdminAccessPolicy;
import vn.covie.merchants.model.MerchantLocationStatus;

@RestController
@RequestMapping("/api/v1/admin/shops")
public class AdminShopController {
    private final AdminAccessPolicy access;
    private final AdminShopReadService service;

    public AdminShopController(AdminAccessPolicy access, AdminShopReadService service) {
        this.access = access;
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<AdminPageResponse<AdminShopSummaryResponse>> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size,
            @RequestParam(required = false) MerchantLocationStatus status,
            @RequestParam(required = false) UUID merchantId,
            @RequestParam(required = false) UUID locationAreaId,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String sort) {
        access.requireAdmin();
        return ResponseEntity.ok()
                .header("Cache-Control", "private, no-store")
                .body(service.search(page, size, status, merchantId, locationAreaId, q, sort));
    }

    @GetMapping("/{id}")
    public ResponseEntity<AdminShopDetailResponse> detail(@PathVariable UUID id) {
        access.requireAdmin();
        return ResponseEntity.ok()
                .header("Cache-Control", "private, no-store")
                .body(service.detail(id));
    }
}
