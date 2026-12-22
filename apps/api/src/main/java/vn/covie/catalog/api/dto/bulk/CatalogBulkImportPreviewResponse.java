package vn.covie.catalog.api.dto.bulk;

import java.util.List;

public record CatalogBulkImportPreviewResponse(
        int totalRows,
        int validRows,
        int invalidRows,
        List<CatalogBulkImportRowResult> rows
) {
}
