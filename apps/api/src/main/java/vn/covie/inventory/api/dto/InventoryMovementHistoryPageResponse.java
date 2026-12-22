package vn.covie.inventory.api.dto;

import java.util.List;

public record InventoryMovementHistoryPageResponse(
        List<InventoryMovementHistoryItemResponse> items,
        int page,
        int size,
        long totalElements,
        boolean hasMore,
        boolean restrictedByAssignedLocations
) {
}
