package vn.covie.admin.api;

import java.time.Instant;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import vn.covie.admin.api.dto.AdminNeedDetailResponse;
import vn.covie.admin.api.dto.AdminNeedSummaryResponse;
import vn.covie.admin.api.dto.AdminPageResponse;
import vn.covie.admin.application.AdminNeedReadService;
import vn.covie.admin.security.AdminAccessPolicy;
import vn.covie.needs.model.NeedStatus;
import vn.covie.needs.model.NeedType;

@RestController
@RequestMapping("/api/v1/admin/need-requests")
public class AdminNeedController {
    private final AdminAccessPolicy access;
    private final AdminNeedReadService service;

    public AdminNeedController(AdminAccessPolicy access, AdminNeedReadService service) {
        this.access = access;
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<AdminPageResponse<AdminNeedSummaryResponse>> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size,
            @RequestParam(required = false) NeedStatus status,
            @RequestParam(required = false) NeedType needType,
            @RequestParam(required = false) UUID categoryId,
            @RequestParam(required = false) UUID locationAreaId,
            @RequestParam(required = false) UUID buyerUserId,
            @RequestParam(required = false) Instant createdFrom,
            @RequestParam(required = false) Instant createdTo,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String sort) {
        access.requireAdmin();
        return ResponseEntity.ok()
                .header("Cache-Control", "private, no-store")
                .body(service.search(page, size, status, needType, categoryId, locationAreaId, buyerUserId, createdFrom, createdTo, q, sort));
    }

    @GetMapping("/{id}")
    public ResponseEntity<AdminNeedDetailResponse> detail(@PathVariable UUID id) {
        access.requireAdmin();
        return ResponseEntity.ok()
                .header("Cache-Control", "private, no-store")
                .body(service.detail(id));
    }
}
