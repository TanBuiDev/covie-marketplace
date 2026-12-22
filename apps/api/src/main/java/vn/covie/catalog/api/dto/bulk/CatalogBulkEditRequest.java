package vn.covie.catalog.api.dto.bulk;

import jakarta.validation.constraints.NotEmpty;
import java.util.List;
import java.util.UUID;

public record CatalogBulkEditRequest(
        @NotEmpty List<UUID> itemIds,
        String action,
        UUID categoryId
) {
}
