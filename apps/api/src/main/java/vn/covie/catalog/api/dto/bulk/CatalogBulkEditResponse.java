package vn.covie.catalog.api.dto.bulk;

import java.util.List;

public record CatalogBulkEditResponse(
        int totalRequested,
        int succeededCount,
        int failedCount,
        List<CatalogBulkEditItemResult> results
) {
}
