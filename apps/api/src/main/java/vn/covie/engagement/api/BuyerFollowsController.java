package vn.covie.engagement.api;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.covie.engagement.api.dto.BatchFollowStatusRequest;
import vn.covie.engagement.api.dto.FollowStatusResponse;
import vn.covie.engagement.api.dto.MerchantFollowSummaryResponse;
import vn.covie.engagement.api.dto.PagedFollowsResponse;
import vn.covie.engagement.application.BuyerEngagementService;

@RestController
@RequestMapping("/api/v1/me/follows/merchants")
@Tag(name = "Buyer Engagement")
@SecurityRequirement(name = "bearerAuth")
public class BuyerFollowsController {
    private final BuyerEngagementService service;

    public BuyerFollowsController(BuyerEngagementService service) {
        this.service = service;
    }

    @PutMapping("/{merchantId}")
    @Operation(summary = "Follow a visible merchant store (idempotent)")
    public ResponseEntity<MerchantFollowSummaryResponse> follow(@PathVariable UUID merchantId) {
        return ResponseEntity.ok(service.followMerchant(merchantId));
    }

    @DeleteMapping("/{merchantId}")
    @Operation(summary = "Unfollow a merchant store (idempotent)")
    public ResponseEntity<Void> unfollow(@PathVariable UUID merchantId) {
        service.unfollowMerchant(merchantId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping
    @Operation(summary = "List authenticated user's followed merchant stores")
    public PagedFollowsResponse list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "24") int size) {
        return service.listFollows(page, size);
    }

    @PostMapping("/status")
    @Operation(summary = "Check follow status for up to 100 merchants in one batch")
    public FollowStatusResponse status(@Valid @RequestBody BatchFollowStatusRequest request) {
        return service.followStatuses(request.merchantIds());
    }
}
