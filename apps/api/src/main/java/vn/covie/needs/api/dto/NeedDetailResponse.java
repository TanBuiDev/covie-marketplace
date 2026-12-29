package vn.covie.needs.api.dto;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import vn.covie.catalog.model.ListingKind;
import vn.covie.moderation.model.ContentModerationStatus;
import vn.covie.needs.model.NeedStatus;
import vn.covie.needs.model.NeedType;

public record NeedDetailResponse(
        UUID id, NeedType type, NeedStatus status, UUID categoryId, String title, String queryText, String description,
        Long requestedQuantity, NeedLocationSummaryResponse locationSummary, int radiusMeters, Instant expiresAt,
        long responseCount, UUID fulfilledOrderId, Set<NeedAllowedAction> allowedActions,
        Instant createdAt, Instant closedAt, ContentModerationStatus moderationStatus, String areaLabel,
        ListingKind listingKind, Long budgetMinVnd, Long budgetMaxVnd, LocalDate desiredOn, int imageCount,
        List<RelatedNeedOrder> relatedOrders, boolean hasMoreRelatedOrders) {
    /** Status comes from the actual buyer-owned order, not inferred from a need or quote. */
    public record RelatedNeedOrder(UUID id, String orderCode, vn.covie.orders.model.OrderStatus status, Instant createdAt) {}
}
