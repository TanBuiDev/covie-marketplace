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
import vn.covie.engagement.api.dto.BatchFavoriteStatusRequest;
import vn.covie.engagement.api.dto.FavoriteStatusResponse;
import vn.covie.engagement.api.dto.PagedFavoritesResponse;
import vn.covie.engagement.application.BuyerEngagementService;

@RestController
@RequestMapping("/api/v1/me/favorites/items")
@Tag(name = "Buyer Engagement")
@SecurityRequirement(name = "bearerAuth")
public class BuyerFavoritesController {
    private final BuyerEngagementService service;

    public BuyerFavoritesController(BuyerEngagementService service) {
        this.service = service;
    }

    @PutMapping("/{itemId}")
    @Operation(summary = "Add a product/service to favorites (idempotent)")
    public ResponseEntity<FavoriteStatusResponse> add(@PathVariable UUID itemId) {
        return ResponseEntity.ok(service.addFavorite(itemId));
    }

    @DeleteMapping("/{itemId}")
    @Operation(summary = "Remove a product/service from favorites (idempotent)")
    public ResponseEntity<Void> remove(@PathVariable UUID itemId) {
        service.removeFavorite(itemId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping
    @Operation(summary = "List authenticated user's favorited catalog items")
    public PagedFavoritesResponse list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "24") int size) {
        return service.listFavorites(page, size);
    }

    @PostMapping("/status")
    @Operation(summary = "Check favorite status for up to 100 catalog items in one batch")
    public FavoriteStatusResponse status(@Valid @RequestBody BatchFavoriteStatusRequest request) {
        return service.favoriteStatuses(request.itemIds());
    }
}
