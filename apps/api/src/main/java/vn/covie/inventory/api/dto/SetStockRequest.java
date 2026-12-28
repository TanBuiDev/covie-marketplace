package vn.covie.inventory.api.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import io.swagger.v3.oas.annotations.media.Schema;

public record SetStockRequest(long stockOnHand, String reasonCode, String note,
        @JsonInclude(JsonInclude.Include.NON_NULL)
        @Schema(description="Optional inventory balance version from the owner's latest inventory read. Rejects stale absolute updates with 409.", minimum="0")
        Long expectedVersion) {
    public SetStockRequest(long stockOnHand,String reasonCode,String note) {
        this(stockOnHand,reasonCode,note,null);
    }
}
