package vn.covie.catalog.api.dto.discovery;

import java.util.List;

/** The numbered fields are supplied only when the client explicitly requests a page. */
public record CatalogDiscoveryResponse(Page page) {
    @io.swagger.v3.oas.annotations.media.Schema(name = "CursorPageResponseCatalogItemSummaryResponse")
    public record Page(List<CatalogItemSummaryResponse> items, boolean hasMore, String nextCursor,
            Integer pageNumber, Integer pageSize, Long totalItems, Long totalPages,
            @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
            java.time.Instant discoveryAsOf) {}
}
