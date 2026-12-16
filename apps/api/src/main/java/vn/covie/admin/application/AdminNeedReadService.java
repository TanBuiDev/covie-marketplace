package vn.covie.admin.application;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.admin.api.dto.AdminNeedDetailResponse;
import vn.covie.admin.api.dto.AdminNeedDetailResponse.AdminNeedResponseItem;
import vn.covie.admin.api.dto.AdminNeedSummaryResponse;
import vn.covie.admin.api.dto.AdminPageResponse;
import vn.covie.admin.security.AdminAccessPolicy;
import vn.covie.catalog.persistence.CategoryRepository;
import vn.covie.location.persistence.LocationAreaRepository;
import vn.covie.merchants.persistence.MerchantLocationRepository;
import vn.covie.merchants.persistence.MerchantProfileRepository;
import vn.covie.needs.model.NeedRequestEntity;
import vn.covie.needs.model.NeedResponseEntity;
import vn.covie.needs.model.NeedStatus;
import vn.covie.needs.model.NeedType;
import vn.covie.needs.persistence.NeedRequestRepository;
import vn.covie.needs.persistence.NeedResponseRepository;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;
import vn.covie.users.persistence.UserRepository;

@Service
public class AdminNeedReadService {
    private final AdminAccessPolicy access;
    private final AdminPageRequestValidator pages;
    private final NeedRequestRepository needRequests;
    private final NeedResponseRepository needResponses;
    private final UserRepository users;
    private final CategoryRepository categories;
    private final LocationAreaRepository locations;
    private final MerchantProfileRepository merchants;
    private final MerchantLocationRepository merchantLocations;

    public AdminNeedReadService(
            AdminAccessPolicy access,
            AdminPageRequestValidator pages,
            NeedRequestRepository needRequests,
            NeedResponseRepository needResponses,
            UserRepository users,
            CategoryRepository categories,
            LocationAreaRepository locations,
            MerchantProfileRepository merchants,
            MerchantLocationRepository merchantLocations) {
        this.access = access;
        this.pages = pages;
        this.needRequests = needRequests;
        this.needResponses = needResponses;
        this.users = users;
        this.categories = categories;
        this.locations = locations;
        this.merchants = merchants;
        this.merchantLocations = merchantLocations;
    }

    @Transactional(readOnly = true)
    public AdminPageResponse<AdminNeedSummaryResponse> search(
            int page, int size, NeedStatus status, NeedType needType,
            UUID categoryId, UUID locationAreaId, UUID buyerUserId,
            Instant createdFrom, Instant createdTo, String q, String sort) {
        access.requireAdmin();
        PageRequest pageRequest = page(page, size, sort);
        org.springframework.data.jpa.domain.Specification<NeedRequestEntity> spec = (root, query, cb) -> {
            java.util.List<jakarta.persistence.criteria.Predicate> predicates = new java.util.ArrayList<>();
            if (status != null) predicates.add(cb.equal(root.get("requestStatus"), status));
            if (needType != null) predicates.add(cb.equal(root.get("needType"), needType));
            if (categoryId != null) predicates.add(cb.equal(root.get("categoryId"), categoryId));
            if (locationAreaId != null) predicates.add(cb.equal(root.get("locationAreaId"), locationAreaId));
            if (buyerUserId != null) predicates.add(cb.equal(root.get("buyerUserId"), buyerUserId));
            if (createdFrom != null) predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), createdFrom));
            if (createdTo != null) predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), createdTo));
            String search = blank(q);
            if (search != null) {
                String pattern = "%" + search.toLowerCase() + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("title")), pattern),
                        cb.like(cb.lower(root.get("queryText")), pattern)
                ));
            }
            return cb.and(predicates.toArray(jakarta.persistence.criteria.Predicate[]::new));
        };
        var result = needRequests.findAll(spec, pageRequest);

        List<AdminNeedSummaryResponse> items = result.getContent().stream().map(this::toSummary).toList();
        return new AdminPageResponse<>(items, result.getTotalElements(), pageRequest.getPageNumber(), pageRequest.getPageSize());
    }

    @Transactional(readOnly = true)
    public AdminNeedDetailResponse detail(UUID id) {
        access.requireAdmin();
        NeedRequestEntity need = needRequests.findById(id)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Need request not found."));

        String buyerName = users.findById(need.getBuyerUserId()).map(u -> u.getDisplayName()).orElse("—");
        String categoryName = categories.findById(need.getCategoryId()).map(c -> c.getName()).orElse("—");
        String locationName = need.getLocationAreaId() != null
                ? locations.findById(need.getLocationAreaId()).map(l -> l.getName()).orElse("—")
                : "Toàn khu vực";

        List<NeedResponseEntity> responseEntities = needResponses.findAllByNeedRequestIdOrderByCreatedAtDescIdDesc(need.getId());
        List<AdminNeedResponseItem> responses = responseEntities.stream().map(r -> {
            String merchantName = merchants.findById(r.getMerchantProfileId()).map(m -> m.getName()).orElse("—");
            String merchantLocationName = merchantLocations.findById(r.getMerchantLocationId()).map(l -> l.getName()).orElse("—");
            return new AdminNeedResponseItem(
                    r.getId(),
                    r.getMerchantProfileId(),
                    merchantName,
                    r.getMerchantLocationId(),
                    merchantLocationName,
                    r.getResponseStatus(),
                    r.getNote(),
                    r.getCreatedByUserId(),
                    r.getCreatedAt(),
                    r.getUpdatedAt(),
                    r.getWithdrawnAt()
            );
        }).toList();

        return new AdminNeedDetailResponse(
                need.getId(),
                need.getBuyerUserId(),
                buyerName,
                need.getNeedType(),
                need.getCategoryId(),
                categoryName,
                need.getTitle(),
                need.getQueryText(),
                need.getDescription(),
                need.getRequestedQuantity(),
                need.getLocationAreaId(),
                locationName,
                need.getSearchRadiusMeters(),
                need.getRequestStatus(),
                need.getModerationStatus(),
                need.getExpiresAt(),
                need.getFulfilledOrderId(),
                need.getClosedAt(),
                need.getCreatedAt(),
                need.getUpdatedAt(),
                responses
        );
    }

    private AdminNeedSummaryResponse toSummary(NeedRequestEntity need) {
        String buyerName = users.findById(need.getBuyerUserId()).map(u -> u.getDisplayName()).orElse("—");
        String categoryName = categories.findById(need.getCategoryId()).map(c -> c.getName()).orElse("—");
        String locationName = need.getLocationAreaId() != null
                ? locations.findById(need.getLocationAreaId()).map(l -> l.getName()).orElse("—")
                : "Toàn khu vực";
        long count = needResponses.countByNeedRequestId(need.getId());

        return new AdminNeedSummaryResponse(
                need.getId(),
                need.getBuyerUserId(),
                buyerName,
                need.getNeedType(),
                need.getCategoryId(),
                categoryName,
                need.getTitle(),
                need.getRequestedQuantity(),
                need.getLocationAreaId(),
                locationName,
                need.getSearchRadiusMeters(),
                need.getRequestStatus(),
                need.getModerationStatus(),
                need.getExpiresAt(),
                need.getFulfilledOrderId(),
                count,
                need.getCreatedAt(),
                need.getUpdatedAt()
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
