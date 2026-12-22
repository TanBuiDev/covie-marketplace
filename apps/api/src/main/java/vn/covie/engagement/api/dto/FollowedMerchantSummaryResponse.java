package vn.covie.engagement.api.dto;

import java.time.Instant;
import java.util.UUID;

public record FollowedMerchantSummaryResponse(
        UUID merchantId,
        String name,
        String slug,
        String description,
        String logoUrl,
        long activeLocationsCount,
        long followerCount,
        Instant followedAt) {}
