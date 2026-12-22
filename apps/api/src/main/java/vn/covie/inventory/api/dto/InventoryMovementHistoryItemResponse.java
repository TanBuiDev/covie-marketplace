package vn.covie.inventory.api.dto;

import java.time.Instant;
import java.util.UUID;
import vn.covie.inventory.model.InventoryMovementType;

public record InventoryMovementHistoryItemResponse(
        UUID id,
        UUID locationVariantId,
        UUID catalogItemId,
        String itemName,
        UUID variantId,
        String variantName,
        UUID locationId,
        String locationName,
        InventoryMovementType movementType,
        long quantity,
        UUID orderId,
        String reasonCode,
        String note,
        UUID actorUserId,
        String actorDisplayName,
        Instant createdAt
) {
}
