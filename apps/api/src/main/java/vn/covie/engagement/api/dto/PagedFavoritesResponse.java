package vn.covie.engagement.api.dto;

import java.util.List;

public record PagedFavoritesResponse(
        List<FavoriteItemSummaryResponse> items,
        int page,
        int size,
        long totalElements,
        boolean hasMore) {}
