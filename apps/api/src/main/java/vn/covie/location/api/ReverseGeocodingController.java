package vn.covie.location.api;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import vn.covie.location.api.dto.ForwardGeocodingResponse;
import vn.covie.location.api.dto.GeocodingCapabilitiesResponse;
import vn.covie.location.api.dto.ReverseGeocodingResponse;
import vn.covie.location.application.ReverseGeocodingService;
import vn.covie.ratelimit.RateLimited;
import vn.covie.ratelimit.RateLimitGroup;
import vn.covie.users.application.UserAddressService;

@RestController
@RequestMapping("/api/v1/me/addresses")
public class ReverseGeocodingController {
    private final ReverseGeocodingService geocoding;
    private final UserAddressService addresses;

    public ReverseGeocodingController(ReverseGeocodingService geocoding, UserAddressService addresses) {
        this.geocoding = geocoding;
        this.addresses = addresses;
    }

    @Operation(operationId = "addressGeocodingCapabilities")
    @GetMapping("/geocoding/capabilities")
    public ResponseEntity<GeocodingCapabilitiesResponse> capabilities(
            @RequestHeader(value = "X-Address-Owner", required = false) UUID owner) {
        addresses.assertOwner(owner);
        return noStore(geocoding.capabilities());
    }

    /** Compatibility for the legacy client only. New clients keep coordinates
     * out of access-log URLs using POST. No browser-side provider requests. */
    @Deprecated
    @RateLimited(RateLimitGroup.PUBLIC_DISCOVERY)
    @Operation(operationId = "reverse")
    @GetMapping("/reverse-geocode")
    public ResponseEntity<ReverseGeocodingResponse> reverseLegacy(@RequestParam double latitude, @RequestParam double longitude,
            @RequestHeader(value = "X-Address-Owner", required = false) UUID owner) {
        addresses.assertOwner(owner);
        return noStore(geocoding.reverse(latitude, longitude));
    }

    @RateLimited(RateLimitGroup.PUBLIC_DISCOVERY)
    @Operation(operationId = "addressReverseGeocode")
    @PostMapping("/geocoding/reverse")
    public ResponseEntity<ReverseGeocodingResponse> reverse(@Valid @RequestBody ReverseRequest request,
            @RequestHeader(value = "X-Address-Owner", required = false) UUID owner) {
        addresses.assertOwner(owner);
        return noStore(geocoding.reverse(request.latitude(), request.longitude()));
    }

    @RateLimited(RateLimitGroup.PUBLIC_DISCOVERY)
    @Operation(operationId = "addressForwardGeocode")
    @PostMapping("/geocoding/search")
    public ResponseEntity<ForwardGeocodingResponse> search(@Valid @RequestBody SearchRequest request,
            @RequestHeader(value = "X-Address-Owner", required = false) UUID owner) {
        addresses.assertOwner(owner);
        return noStore(geocoding.search(request.query()));
    }

    private static <T> ResponseEntity<T> noStore(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore().cachePrivate()).body(body);
    }

    public record ReverseRequest(@NotNull Double latitude, @NotNull Double longitude) {}
    public record SearchRequest(@NotBlank @Size(min = 3, max = 200) String query) {}
}
