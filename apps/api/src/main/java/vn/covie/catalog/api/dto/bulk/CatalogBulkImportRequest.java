package vn.covie.catalog.api.dto.bulk;

import jakarta.validation.constraints.NotBlank;

public record CatalogBulkImportRequest(@NotBlank String csvContent) {
}
