package vn.covie.admin.api.dto;

import java.time.Instant;
import java.util.UUID;
import vn.covie.moderation.model.ContentModerationStatus;
import vn.covie.needs.model.NeedStatus;
import vn.covie.needs.model.NeedType;

public record AdminNeedSummaryResponse(
        UUID id,
        UUID buyerUserId,
        String buyerDisplayName,
        NeedType needType,
        UUID categoryId,
        String categoryName,
        String title,
        Long requestedQuantity,
        UUID locationAreaId,
        String locationAreaName,
        int searchRadiusMeters,
        NeedStatus requestStatus,
        ContentModerationStatus moderationStatus,
        Instant expiresAt,
        UUID fulfilledOrderId,
        long responseCount,
        Instant createdAt,
        Instant updatedAt
) {}
