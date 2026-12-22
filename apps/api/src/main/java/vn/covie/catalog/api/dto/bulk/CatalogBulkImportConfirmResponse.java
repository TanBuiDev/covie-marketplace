package vn.covie.catalog.api.dto.bulk;

import java.util.List;

public record CatalogBulkImportConfirmResponse(
        int totalRows,
        int createdCount,
        int failedCount,
        List<CatalogBulkImportRowResult> rowResults
) {
}
