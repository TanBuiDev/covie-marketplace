package vn.covie.engagement.api.dto;

import java.util.UUID;

public record MerchantFollowSummaryResponse(
        UUID merchantId,
        long followerCount,
        boolean following) {}
