package vn.covie.admin.api.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import vn.covie.moderation.model.ContentModerationStatus;
import vn.covie.needs.model.NeedResponseStatus;
import vn.covie.needs.model.NeedStatus;
import vn.covie.needs.model.NeedType;

public record AdminNeedDetailResponse(
        UUID id,
        UUID buyerUserId,
        String buyerDisplayName,
        NeedType needType,
        UUID categoryId,
        String categoryName,
        String title,
        String queryText,
        String description,
        Long requestedQuantity,
        UUID locationAreaId,
        String locationAreaName,
        int searchRadiusMeters,
        NeedStatus requestStatus,
        ContentModerationStatus moderationStatus,
        Instant expiresAt,
        UUID fulfilledOrderId,
        Instant closedAt,
        Instant createdAt,
        Instant updatedAt,
        List<AdminNeedResponseItem> responses
) {
    public record AdminNeedResponseItem(
            UUID id,
            UUID merchantProfileId,
            String merchantName,
            UUID merchantLocationId,
            String merchantLocationName,
            NeedResponseStatus responseStatus,
            String note,
            UUID createdByUserId,
            Instant createdAt,
            Instant updatedAt,
            Instant withdrawnAt
    ) {}
}
