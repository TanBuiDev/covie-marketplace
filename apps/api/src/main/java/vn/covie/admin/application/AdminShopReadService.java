package vn.covie.admin.application;

import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.admin.api.dto.AdminPageResponse;
import vn.covie.admin.api.dto.AdminShopDetailResponse;
import vn.covie.admin.api.dto.AdminShopSummaryResponse;
import vn.covie.admin.security.AdminAccessPolicy;
import vn.covie.location.persistence.LocationAreaRepository;
import vn.covie.merchants.model.MerchantLocationEntity;
import vn.covie.merchants.model.MerchantLocationStatus;
import vn.covie.merchants.persistence.MerchantLocationRepository;
import vn.covie.merchants.persistence.MerchantProfileRepository;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

@Service
public class AdminShopReadService {
    private final AdminAccessPolicy access;
    private final AdminPageRequestValidator pages;
    private final MerchantLocationRepository locations;
    private final MerchantProfileRepository merchants;
    private final LocationAreaRepository locationAreas;

    public AdminShopReadService(
            AdminAccessPolicy access,
            AdminPageRequestValidator pages,
            MerchantLocationRepository locations,
            MerchantProfileRepository merchants,
            LocationAreaRepository locationAreas) {
        this.access = access;
        this.pages = pages;
        this.locations = locations;
        this.merchants = merchants;
        this.locationAreas = locationAreas;
    }

    @Transactional(readOnly = true)
    public AdminPageResponse<AdminShopSummaryResponse> search(
            int page, int size, MerchantLocationStatus status,
            UUID merchantId, UUID locationAreaId, String q, String sort) {
        access.requireAdmin();
        PageRequest pageRequest = page(page, size, sort);

        org.springframework.data.jpa.domain.Specification<MerchantLocationEntity> spec = (root, query, cb) -> {
            var predicates = new java.util.ArrayList<jakarta.persistence.criteria.Predicate>();
            predicates.add(cb.isNull(root.get("deletedAt")));
            if (status != null) predicates.add(cb.equal(root.get("locationStatus"), status));
            if (merchantId != null) predicates.add(cb.equal(root.get("merchantProfileId"), merchantId));
            if (locationAreaId != null) predicates.add(cb.equal(root.get("locationAreaId"), locationAreaId));
            String search = blank(q);
            if (search != null) {
                String pattern = "%" + search.toLowerCase() + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("name")), pattern),
                        cb.like(cb.lower(root.get("addressText")), pattern)
                ));
            }
            return cb.and(predicates.toArray(jakarta.persistence.criteria.Predicate[]::new));
        };

        var result = locations.findAll(spec, pageRequest);
        List<AdminShopSummaryResponse> items = result.getContent().stream().map(this::toSummary).toList();
        return new AdminPageResponse<>(items, result.getTotalElements(), pageRequest.getPageNumber(), pageRequest.getPageSize());
    }

    @Transactional(readOnly = true)
    public AdminShopDetailResponse detail(UUID id) {
        access.requireAdmin();
        MerchantLocationEntity location = locations.findById(id)
                .filter(l -> l.getDeletedAt() == null)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Shop location not found."));

        String merchantName = merchants.findById(location.getMerchantProfileId()).map(m -> m.getName()).orElse("—");
        String areaName = location.getLocationAreaId() != null
                ? locationAreas.findById(location.getLocationAreaId()).map(a -> a.getName()).orElse("—")
                : "Toàn khu vực";

        return new AdminShopDetailResponse(
                location.getId(),
                location.getMerchantProfileId(),
                merchantName,
                location.getName(),
                location.getAddressText(),
                location.getLocationAreaId(),
                areaName,
                location.getLocationStatus(),
                location.getPinSource(),
                location.getTimezone(),
                location.isPickupEnabled(),
                location.isSellerDeliveryEnabled(),
                location.isServiceEnabled(),
                location.getMinimumDeliveryOrder(),
                location.getCurrencyCode(),
                location.getCreatedAt(),
                location.getUpdatedAt()
        );
    }

    private AdminShopSummaryResponse toSummary(MerchantLocationEntity location) {
        String merchantName = merchants.findById(location.getMerchantProfileId()).map(m -> m.getName()).orElse("—");
        String areaName = location.getLocationAreaId() != null
                ? locationAreas.findById(location.getLocationAreaId()).map(a -> a.getName()).orElse("—")
                : "Toàn khu vực";

        return new AdminShopSummaryResponse(
                location.getId(),
                location.getMerchantProfileId(),
                merchantName,
                location.getName(),
                location.getAddressText(),
                location.getLocationAreaId(),
                areaName,
                location.getLocationStatus(),
                location.isPickupEnabled(),
                location.isSellerDeliveryEnabled(),
                location.isServiceEnabled(),
                location.getCreatedAt(),
                location.getUpdatedAt()
        );
    }

    private PageRequest page(int page, int size, String sort) {
        var request = pages.validate(page, size, sort);
        return PageRequest.of(request.page(), request.size(), switch (request.sort()) {
            case "CREATED_ASC" -> Sort.by("createdAt", "id").ascending();
            case "UPDATED_DESC" -> Sort.by("updatedAt", "id").descending();
            default -> Sort.by("createdAt", "id").descending();
        });
    }

    private String blank(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
