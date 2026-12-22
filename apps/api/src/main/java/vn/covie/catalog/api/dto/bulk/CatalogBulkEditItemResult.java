package vn.covie.catalog.api.dto.bulk;

import java.util.UUID;

public record CatalogBulkEditItemResult(
        UUID itemId,
        boolean ok,
        String error,
        Long newVersion
) {
}
