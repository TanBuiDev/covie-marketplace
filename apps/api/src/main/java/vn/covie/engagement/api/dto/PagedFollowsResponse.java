package vn.covie.engagement.api.dto;

import java.util.List;

public record PagedFollowsResponse(
        List<FollowedMerchantSummaryResponse> items,
        int page,
        int size,
        long totalElements,
        boolean hasMore) {}
