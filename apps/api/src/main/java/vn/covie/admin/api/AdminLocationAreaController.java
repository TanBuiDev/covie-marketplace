package vn.covie.admin.api;

import java.net.URI;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import vn.covie.admin.api.dto.AdminLocationAreaResponse;
import vn.covie.admin.api.dto.CreateLocationAreaRequest;
import vn.covie.admin.api.dto.UpdateLocationAreaRequest;
import vn.covie.admin.api.dto.UpdateLocationAreaStatusRequest;
import vn.covie.admin.security.AdminAccessPolicy;
import vn.covie.audit.AuditLogWriter;
import vn.covie.location.model.LocationAreaEntity;
import vn.covie.location.model.LocationAreaStatus;
import vn.covie.location.persistence.LocationAreaRepository;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

@RestController
@RequestMapping("/api/v1/admin/location-areas")
public class AdminLocationAreaController {
    private final AdminAccessPolicy access;
    private final LocationAreaRepository repository;
    private final AuditLogWriter auditWriter;
    private final AppClock clock;

    public AdminLocationAreaController(
            AdminAccessPolicy access,
            LocationAreaRepository repository,
            AuditLogWriter auditWriter,
            AppClock clock) {
        this.access = access;
        this.repository = repository;
        this.auditWriter = auditWriter;
        this.clock = clock;
    }

    @GetMapping
    public ResponseEntity<List<AdminLocationAreaResponse>> list() {
        access.requireAdmin();
        List<LocationAreaEntity> list = repository.findAllByStatusNotOrderBySortOrderAscNameAsc(LocationAreaStatus.DELETED);
        List<AdminLocationAreaResponse> responses = list.stream().map(this::toResponse).toList();
        return ResponseEntity.ok()
                .header("Cache-Control", "private, no-store")
                .body(responses);
    }

    @GetMapping("/{id}")
    public ResponseEntity<AdminLocationAreaResponse> detail(@PathVariable UUID id) {
        access.requireAdmin();
        LocationAreaEntity area = repository.findById(id)
                .filter(a -> a.getStatus() != LocationAreaStatus.DELETED)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Location area not found."));
        return ResponseEntity.ok()
                .header("Cache-Control", "private, no-store")
                .body(toResponse(area));
    }

    @PostMapping
    @Transactional
    public ResponseEntity<AdminLocationAreaResponse> create(
            @RequestBody CreateLocationAreaRequest req,
            @RequestHeader(value = "X-Request-Id", required = false) String requestId) {
        UUID adminId = access.requireAdmin().userId();
        if (req.name() == null || req.name().isBlank() || req.slug() == null || req.slug().isBlank() || req.areaType() == null) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY, "Name, slug and areaType are required.");
        }
        if (req.parentId() != null && !repository.existsById(req.parentId())) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY, "Parent area does not exist.");
        }

        Instant now = clock.now();
        UUID id = UUID.randomUUID();
        LocationAreaEntity area = LocationAreaEntity.create(id, req.parentId(), req.areaType(), req.name(), req.slug(), req.sortOrder(), now);
        repository.save(area);

        auditWriter.securityEvent(adminId, "ADMIN_LOCATION_AREA_CREATE", "LOCATION_AREA", id, requestId,
                Map.of("name", req.name(), "areaType", req.areaType().name(), "slug", req.slug()));

        return ResponseEntity.created(URI.create("/api/v1/admin/location-areas/" + id))
                .header("Cache-Control", "private, no-store")
                .body(toResponse(area));
    }

    @PutMapping("/{id}")
    @Transactional
    public ResponseEntity<AdminLocationAreaResponse> update(
            @PathVariable UUID id,
            @RequestBody UpdateLocationAreaRequest req,
            @RequestHeader(value = "X-Request-Id", required = false) String requestId) {
        UUID adminId = access.requireAdmin().userId();
        if (req.name() == null || req.name().isBlank() || req.slug() == null || req.slug().isBlank() || req.areaType() == null) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY, "Name, slug and areaType are required.");
        }
        if (id.equals(req.parentId())) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY, "Area cannot be its own parent.");
        }
        if (req.parentId() != null && !repository.existsById(req.parentId())) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY, "Parent area does not exist.");
        }

        LocationAreaEntity area = repository.findById(id)
                .filter(a -> a.getStatus() != LocationAreaStatus.DELETED)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Location area not found."));

        Instant now = clock.now();
        area.update(req.name(), req.slug(), req.areaType(), req.parentId(), req.sortOrder(), now);
        repository.save(area);

        auditWriter.securityEvent(adminId, "ADMIN_LOCATION_AREA_UPDATE", "LOCATION_AREA", id, requestId,
                Map.of("name", req.name(), "areaType", req.areaType().name(), "slug", req.slug()));

        return ResponseEntity.ok()
                .header("Cache-Control", "private, no-store")
                .body(toResponse(area));
    }

    @PatchMapping("/{id}/status")
    @Transactional
    public ResponseEntity<AdminLocationAreaResponse> setStatus(
            @PathVariable UUID id,
            @RequestBody UpdateLocationAreaStatusRequest req,
            @RequestHeader(value = "X-Request-Id", required = false) String requestId) {
        UUID adminId = access.requireAdmin().userId();
        if (req.status() == null) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY, "Status is required.");
        }

        LocationAreaEntity area = repository.findById(id)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Location area not found."));

        Instant now = clock.now();
        area.setStatus(req.status(), now);
        repository.save(area);

        auditWriter.securityEvent(adminId, "ADMIN_LOCATION_AREA_STATUS_CHANGE", "LOCATION_AREA", id, requestId,
                Map.of("newStatus", req.status().name()));

        return ResponseEntity.ok()
                .header("Cache-Control", "private, no-store")
                .body(toResponse(area));
    }

    private AdminLocationAreaResponse toResponse(LocationAreaEntity area) {
        return new AdminLocationAreaResponse(
                area.getId(),
                area.getParentId(),
                area.getAreaType(),
                area.getName(),
                area.getSlug(),
                area.getStatus(),
                area.getSortOrder(),
                area.getCreatedAt(),
                area.getUpdatedAt()
        );
    }
}
