package vn.covie.needs.api.dto;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import vn.covie.catalog.model.ListingKind;
import vn.covie.moderation.model.ContentModerationStatus;
import vn.covie.needs.model.NeedStatus;
import vn.covie.needs.model.NeedType;

public record NeedSummaryResponse(UUID id, NeedType type, NeedStatus status, UUID categoryId, String title,
        int radiusMeters, Instant expiresAt, long responseCount, Instant createdAt, String description, Long requestedQuantity, String areaLabel,
        ContentModerationStatus moderationStatus, ListingKind listingKind, Long budgetMinVnd, Long budgetMaxVnd, LocalDate desiredOn, int imageCount) {}
