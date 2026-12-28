package vn.covie.reviews.api;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.covie.reviews.api.dto.RatingSummary;
import vn.covie.reviews.application.CatalogRatingsSummaryService;

@RestController
public class CatalogRatingsSummaryController {
    private final CatalogRatingsSummaryService ratings;
    public CatalogRatingsSummaryController(CatalogRatingsSummaryService ratings){this.ratings=ratings;}

    @GetMapping("/api/v1/catalog/items/ratings")
    public Map<UUID,RatingSummary> summaries(
            @io.swagger.v3.oas.annotations.Parameter(description="1 to 50 unique catalog item UUIDs. Hidden/unavailable IDs are omitted.")
            @RequestParam List<UUID> itemIds){
        return ratings.summaries(itemIds);
    }
}
