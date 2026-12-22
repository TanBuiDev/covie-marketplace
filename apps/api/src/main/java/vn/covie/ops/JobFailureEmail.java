package vn.covie.ops;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.micrometer.core.instrument.MeterRegistry;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "covie.alert.email.enabled", havingValue = "true")
final class JobFailureEmail {
    private final MeterRegistry metrics;
    private final ObjectMapper json;
    private final String recipient;
    private final String token;
    private final URI endpoint;
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
    private long acknowledged;

    JobFailureEmail(MeterRegistry metrics, ObjectMapper json,
                    @Value("${covie.alert.email.account}") String account,
                    @Value("${covie.alert.email.token}") String token,
                    @Value("${covie.alert.email.recipient}") String recipient) {
        if (!account.matches("[a-f0-9]{32}") || !token.matches("[!-~]+")
                || !recipient.matches("[a-zA-Z0-9._+%-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}")) {
            throw new IllegalArgumentException("Invalid operational mail configuration");
        }
        this.json = json;
        this.metrics = metrics;
        this.recipient = recipient;
        this.token = token;
        this.endpoint = URI.create("https://api.cloudflare.com/client/v4/accounts/" + account + "/email/sending/send");
    }

    // One summary per interval. Never include exception messages, customer data or session details.
    @Scheduled(initialDelay = 300000, fixedDelay = 300000)
    void check() {
        long total = (long) metrics.find("covie.scheduler.failures").counters().stream()
                .mapToDouble(counter -> counter.count()).sum();
        if (total <= acknowledged) return;
        try {
            HttpRequest request = HttpRequest.newBuilder(endpoint)
                    .header("Authorization", "Bearer " + token)
                    .header("Content-Type", "application/json")
                    .timeout(Duration.ofSeconds(6))
                    .POST(HttpRequest.BodyPublishers.ofByteArray(payload(total - acknowledged))).build();
            var response = client.send(request, HttpResponse.BodyHandlers.ofByteArray());
            if (response.statusCode() == 200 && accepted(json.readTree(response.body()))) {
                acknowledged = total;
                metrics.counter("covie.alert.email.accepted").increment();
                return;
            }
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        } catch (java.io.IOException | RuntimeException ignored) {
            // Record failure without logging provider bodies or headers.
        }
        metrics.counter("covie.alert.email.failures").increment();
    }

    byte[] payload(long failures) throws java.io.IOException {
        return json.writeValueAsBytes(Map.of("from", "alerts@mail.covie.tanbui.io.vn", "to", recipient,
                "subject", "CoVie · Lỗi tác vụ nền",
                "text", "CoVie ghi nhận " + failures + " lần chạy tác vụ nền thất bại. Hãy kiểm tra bảng giám sát."));
    }

    boolean accepted(JsonNode response) {
        if (response == null || !response.path("success").asBoolean(false)) return false;
        var result = response.path("result");
        for (String field : new String[]{"delivered", "queued"}) {
            for (var address : result.path(field)) {
                if (recipient.equalsIgnoreCase(address.asText())) return true;
            }
        }
        return false;
    }
}
