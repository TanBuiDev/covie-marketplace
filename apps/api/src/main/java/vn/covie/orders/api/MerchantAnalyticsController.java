package vn.covie.orders.api;

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.covie.orders.api.dto.MerchantAnalyticsOverviewResponse;
import vn.covie.orders.application.MerchantAnalyticsService;

@RestController
@RequestMapping("/api/v1/merchants/{merchantId}/analytics")
public class MerchantAnalyticsController {
    private final MerchantAnalyticsService analytics;

    public MerchantAnalyticsController(MerchantAnalyticsService analytics) {
        this.analytics = analytics;
    }

    @GetMapping("/overview")
    public ResponseEntity<MerchantAnalyticsOverviewResponse> overview(
            @PathVariable UUID merchantId,
            @RequestParam(defaultValue = "30") int days,
            @RequestParam(required = false) String status
    ) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, "private, no-store")
                .body(analytics.overview(merchantId, days, status));
    }

    @GetMapping(value = "/export.csv", produces = "text/csv; charset=UTF-8")
    public ResponseEntity<org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody> exportCsv(
            @PathVariable UUID merchantId,
            @RequestParam(defaultValue = "30") int days,
            @RequestParam(required = false) String status
    ) {
        MerchantAnalyticsService.CsvExportPlan plan = analytics.prepareCsvExport(merchantId, days, status);
        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.CACHE_CONTROL, "private, no-store");
        headers.setContentType(new MediaType("text", "csv", StandardCharsets.UTF_8));
        headers.setContentDisposition(
                ContentDisposition.attachment()
                        .filename("covie-merchant-analytics-" + days + "d.csv")
                        .build()
        );
        String totalStr = Long.toString(plan.totalRows());
        headers.set("X-Export-Total-Rows", totalStr);
        headers.set("X-Export-Returned-Rows", totalStr);
        headers.set("X-Export-Has-More", "false");
        headers.set("X-Export-Truncated", "false");
        headers.set(
                HttpHeaders.ACCESS_CONTROL_EXPOSE_HEADERS,
                "X-Export-Total-Rows, X-Export-Returned-Rows, X-Export-Has-More, X-Export-Truncated, Content-Disposition"
        );

        org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody body = outputStream -> {
            try (java.io.Writer writer = new java.io.OutputStreamWriter(outputStream, StandardCharsets.UTF_8)) {
                analytics.writeCsvStream(plan, writer);
                writer.flush();
            }
        };
        return ResponseEntity.ok()
                .headers(headers)
                .body(body);
    }
}
