package vn.covie.engagement.api;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.covie.engagement.api.dto.MerchantFollowSummaryResponse;
import vn.covie.engagement.application.BuyerEngagementService;

@RestController
@RequestMapping("/api/v1/catalog/merchants/{merchantId}/follow-summary")
@Tag(name = "Catalog")
public class PublicMerchantFollowController {
    private final BuyerEngagementService service;

    public PublicMerchantFollowController(BuyerEngagementService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "Get real follower count and current actor following status for a visible merchant")
    public ResponseEntity<MerchantFollowSummaryResponse> summary(@PathVariable UUID merchantId) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(service.merchantFollowSummary(merchantId));
    }
}
