package vn.covie.catalog.api.dto.bulk;

import java.util.UUID;

public record CatalogBulkImportRowResult(
        int rowNumber,
        boolean valid,
        String name,
        String error,
        UUID createdItemId
) {
}
