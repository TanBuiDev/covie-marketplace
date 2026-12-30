package vn.covie.location.application;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.Flow;
import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import vn.covie.location.api.dto.ForwardGeocodingResponse;
import vn.covie.location.api.dto.GeocodingCapabilitiesResponse;
import vn.covie.location.api.dto.ReverseGeocodingResponse;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

/** One explicit lookup against an operator-approved private, Nominatim-compatible
 * service, never the public OSM Nominatim endpoint. Do not cache, persist or log
 * the user coordinates, search terms, response bodies or provider URL. */
@Service
public class ReverseGeocodingService {
    private static final String ATTRIBUTION = "© OpenStreetMap contributors";
    private static final String ATTRIBUTION_URL = "https://www.openstreetmap.org/copyright";
    private static final int MAX_BYTES = 32_768;
    private static final long MIN_ATTEMPT_NANOS = Duration.ofSeconds(1).toNanos();
    private static final URI GEOAPIFY_REVERSE = URI.create("https://api-eu.geoapify.com/v1/geocode/reverse");
    private static final URI GEOAPIFY_SEARCH = URI.create("https://api-eu.geoapify.com/v1/geocode/search");
    private final String geoapifyKey;
    private final Runnable quota;
    private final URI reverse;
    private final URI search;
    private final String userAgent;
    private final ObjectMapper mapper;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).followRedirects(HttpClient.Redirect.NEVER).build();
    private long lastAttempt;
    private boolean inFlight;

    @Autowired
    public ReverseGeocodingService(
            @Value("${COVIE_GEOCODING_REVERSE_URL:}") String reverse,
            @Value("${COVIE_GEOCODING_SEARCH_URL:}") String search,
            @Value("${COVIE_GEOCODING_PRIVACY_APPROVED:false}") boolean approved,
            @Value("${COVIE_GEOCODING_GEOAPIFY_API_KEY:}") String geoapifyKey,
            @Value("${COVIE_GEOCODING_USER_AGENT:CoVie/1.0 (https://github.com/TanBuiDev/covie)}") String userAgent,
            ObjectMapper mapper, Environment environment, GeocodingQuota quota) {
        this(reverse, search, approved, geoapifyKey, userAgent, mapper,
            environment.acceptsProfiles(Profiles.of("test")), GEOAPIFY_REVERSE, GEOAPIFY_SEARCH, quota::admit);
    }

    ReverseGeocodingService(String reverse, String search, boolean approved, String userAgent,
                           ObjectMapper mapper, boolean allowTestLoopback) {
        this(reverse, search, approved, "", userAgent, mapper, allowTestLoopback, GEOAPIFY_REVERSE, GEOAPIFY_SEARCH, () -> {});
    }

    ReverseGeocodingService(String reverse, String search, boolean approved, String geoapifyKey,
                            String userAgent, ObjectMapper mapper, boolean allowTestLoopback,
                            URI geoapifyReverse, URI geoapifySearch, Runnable quota) {
        // A configured invalid key must not silently fall back to another provider.
        String key=geoapifyKey == null ? "" : geoapifyKey.strip();
        boolean keyValid=key.matches("[A-Za-z0-9_-]{8,128}");
        this.geoapifyKey=approved && keyValid ? key : "";
        this.quota=quota;
        boolean selected=!key.isEmpty();
        this.reverse=selected ? (this.geoapifyKey.isEmpty() ? null : geoapifyReverse) : endpoint(reverse,approved,allowTestLoopback);
        this.search=selected ? (this.geoapifyKey.isEmpty() ? null : geoapifySearch) : endpoint(search,approved,allowTestLoopback);
        this.userAgent = userAgent;
        this.mapper = mapper;
    }

    public GeocodingCapabilitiesResponse capabilities() {
        return new GeocodingCapabilitiesResponse(reverse != null, search != null);
    }

    public ReverseGeocodingResponse reverse(double latitude, double longitude) {
        if (!validCoordinates(latitude, longitude)) throw invalid();
        if (reverse == null) throw unavailable();
        if (isGeoapify()) {
            JsonNode response = lookup(reverse, "format=json&lang=vi&limit=1&lat=" + latitude + "&lon=" + longitude
                + "&apiKey=" + geoapifyKey);
            JsonNode places=geoapifyResults(response);
            if (places.isEmpty()) throw noResult();
            JsonNode first=places.get(0);
            if (!"vn".equalsIgnoreCase(first.path("country_code").asText(""))) throw noResult();
            if (!hasOpenStreetMapSource(first)) throw noResult();
            String address=readAddress(first,"formatted");
            if (address == null) throw unavailable();
            return new ReverseGeocodingResponse(address,"Powered by Geoapify","https://www.geoapify.com/",ATTRIBUTION,ATTRIBUTION_URL);
        }
        JsonNode response = lookup(reverse, "format=jsonv2&addressdetails=0&accept-language=vi&lat=" + latitude + "&lon=" + longitude);
        if (response == null || !response.isObject()) throw unavailable();
        if (response.has("error")) throw noResult();
        String address = readAddress(response,"display_name");
        if (address == null) throw unavailable();
        return new ReverseGeocodingResponse(address, ATTRIBUTION, ATTRIBUTION_URL);
    }

    public ForwardGeocodingResponse search(String raw) {
        String query = raw == null ? "" : raw.strip();
        if (query.length() < 3 || query.length() > 200 || query.chars().anyMatch(Character::isISOControl))
            throw invalid();
        if (search == null) throw unavailable();
        String encoded=URLEncoder.encode(query,StandardCharsets.UTF_8);
        JsonNode response = isGeoapify()
            ? geoapifyResults(lookup(search,"format=json&lang=vi&limit=5&filter=countrycode:vn&text="+encoded+"&apiKey="+geoapifyKey))
            : lookup(search, "format=jsonv2&addressdetails=1&accept-language=vi&countrycodes=vn&limit=5&q="+encoded);
        if (response == null || !response.isArray()) throw unavailable();
        var results = new ArrayList<ForwardGeocodingResponse.GeocodingPlaceResult>();
        for (JsonNode place : response) {
            if (results.size() >= 5) break;
            String country=isGeoapify() ? place.path("country_code").asText("") : place.path("address").path("country_code").asText("");
            if (!place.isObject() || !"vn".equalsIgnoreCase(country)) continue;
            if (isGeoapify() && !hasOpenStreetMapSource(place)) continue;
            String address = readAddress(place,isGeoapify()?"formatted":"display_name");
            double latitude = decimal(place.path("lat")), longitude = decimal(place.path("lon"));
            if (address != null && validCoordinates(latitude, longitude))
                results.add(new ForwardGeocodingResponse.GeocodingPlaceResult(address, latitude, longitude));
        }
        return isGeoapify()
            ? new ForwardGeocodingResponse(List.copyOf(results),"Powered by Geoapify","https://www.geoapify.com/",ATTRIBUTION,ATTRIBUTION_URL)
            : new ForwardGeocodingResponse(List.copyOf(results), ATTRIBUTION, ATTRIBUTION_URL,null,null);
    }

    private synchronized void admit() {
        long now = System.nanoTime();
        if (inFlight || (lastAttempt != 0 && now - lastAttempt < MIN_ATTEMPT_NANOS))
            throw new ApiException(ErrorCode.RATE_LIMIT_EXCEEDED, HttpStatus.TOO_MANY_REQUESTS,
                    "Vui lòng chờ trước khi tìm địa chỉ tiếp theo.");
        lastAttempt = now;
        inFlight = true;
    }
    private synchronized void release() { inFlight = false; }

    private JsonNode lookup(URI endpoint, String encodedQuery) {
        admit();
        CompletableFuture<HttpResponse<byte[]>> pending = null;
        try {
            if (isGeoapify()) quota.run();
            URI uri = URI.create(endpoint.toASCIIString() + "?" + encodedQuery);
            HttpRequest request = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(4))
                .header("User-Agent", userAgent).header("Accept", "application/json").GET().build();
            pending = http.sendAsync(request, ignored -> new BoundedBody());
            var response = pending.get(5, TimeUnit.SECONDS);
            if (response.statusCode() == 429)
                throw new ApiException(ErrorCode.RATE_LIMIT_EXCEEDED, HttpStatus.TOO_MANY_REQUESTS,
                        "Vui lòng chờ trước khi tìm địa chỉ tiếp theo.");
            if (response.statusCode() != 200) throw unavailable();
            return mapper.readTree(response.body());
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (ApiException known) { throw known; }
        catch (Exception failure) { throw unavailable(); }
        finally {
            if (pending != null && !pending.isDone()) pending.cancel(true);
            release();
        }
    }

    private static URI endpoint(String configured, boolean approved, boolean allowTestLoopback) {
        if (!approved || configured == null || configured.isBlank()) return null;
        try {
            URI u = URI.create(configured.strip());
            String host = u.getHost();
            if (host == null || u.getRawQuery() != null || u.getRawFragment() != null || u.getRawUserInfo() != null) return null;
            host = host.toLowerCase(Locale.ROOT).replaceAll("\\.$", "");
            // Explicit operations approval is required even on a private endpoint.
            if (host.equals("openstreetmap.org") || host.endsWith(".openstreetmap.org")
                || host.equals("nominatim.org") || host.endsWith(".nominatim.org")
                || host.equals("openstreetmap.fr") || host.endsWith(".openstreetmap.fr")
                || host.equals("openstreetmap.de") || host.endsWith(".openstreetmap.de")) return null;
            boolean testLocal = allowTestLoopback && "http".equalsIgnoreCase(u.getScheme()) && "localhost".equals(host);
            return "https".equalsIgnoreCase(u.getScheme()) || testLocal ? u : null;
        } catch (IllegalArgumentException invalid) { return null; }
    }

    private static boolean validCoordinates(double lat, double lng) {
        return Double.isFinite(lat) && lat >= -90 && lat <= 90 && Double.isFinite(lng) && lng >= -180 && lng <= 180;
    }
    private static double decimal(JsonNode node) {
        if (!node.isNumber() && !node.isTextual()) return Double.NaN;
        try { return Double.parseDouble(node.asText()); } catch (NumberFormatException invalid) { return Double.NaN; }
    }
    private boolean isGeoapify() { return !geoapifyKey.isEmpty(); }
    // This adapter advertises OSM data attribution. Until other source
    // licences are reviewed, reject unknown/missing sources rather than
    // misattribute data or expose an untrusted upstream attribution URL.
    private static boolean hasOpenStreetMapSource(JsonNode place) {
        JsonNode source=place.path("datasource");
        return "openstreetmap".equalsIgnoreCase(source.path("sourcename").asText(""))
            && "Open Database License".equalsIgnoreCase(source.path("license").asText(""))
            && ATTRIBUTION_URL.equals(source.path("url").asText(""));
    }
    private static JsonNode geoapifyResults(JsonNode node) {
        if (node == null || !node.path("results").isArray()) throw unavailable();
        return node.path("results");
    }
    private static ApiException noResult() {
        return new ApiException(ErrorCode.RESOURCE_NOT_FOUND,HttpStatus.NOT_FOUND,"Không tìm thấy địa chỉ tại vị trí này. Vui lòng nhập địa chỉ.");
    }
    private static String readAddress(JsonNode node, String field) {
        JsonNode value = node.path(field);
        if (!value.isTextual()) return null;
        String text = value.asText().strip();
        return text.isBlank() || text.length() > 1000 || text.chars().anyMatch(Character::isISOControl) ? null : text;
    }
    private static ApiException invalid() {
        return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Tọa độ hoặc nội dung tìm kiếm không hợp lệ.");
    }
    private static ApiException unavailable() {
        return new ApiException(ErrorCode.INTERNAL_ERROR, HttpStatus.SERVICE_UNAVAILABLE,
            "Không thể tra cứu địa chỉ. Vui lòng nhập địa chỉ thủ công.");
    }

    // Cancel oversized upstream responses as they arrive rather than retaining
    // unbounded body buffers. No provider body or request URI is logged.
    private static class BoundedBody implements HttpResponse.BodySubscriber<byte[]> {
        private final CompletableFuture<byte[]> body = new CompletableFuture<>();
        private final ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        private Flow.Subscription subscription;
        @Override public CompletionStage<byte[]> getBody() { return body; }
        @Override public void onSubscribe(Flow.Subscription s) {
            subscription = s;
            s.request(1);
        }
        @Override public void onNext(List<ByteBuffer> values) {
            for (var value : values) {
                if (value.remaining() > MAX_BYTES - buffer.size()) {
                    subscription.cancel();
                    body.completeExceptionally(new IllegalStateException("Provider response too large."));
                    return;
                }
                byte[] bytes = new byte[value.remaining()];
                value.get(bytes);
                buffer.writeBytes(bytes);
            }
            subscription.request(1);
        }
        @Override public void onError(Throwable failure) { body.completeExceptionally(failure); }
        @Override public void onComplete() { body.complete(buffer.toByteArray()); }
    }
}
