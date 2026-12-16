package vn.covie.admin.api;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.covie.admin.api.dto.AdminAnalyticsOverviewResponse;
import vn.covie.admin.application.AdminAnalyticsService;

@RestController
@RequestMapping("/api/v1/admin/analytics")
public class AdminAnalyticsController {
    private final AdminAnalyticsService analytics;

    public AdminAnalyticsController(AdminAnalyticsService analytics) {
        this.analytics = analytics;
    }

    @GetMapping("/overview")
    public ResponseEntity<AdminAnalyticsOverviewResponse> overview(
            @RequestParam(defaultValue = "30") int days
    ) {
        return ResponseEntity.ok()
                .header("Cache-Control", "private, no-store")
                .body(analytics.overview(days));
    }
}
