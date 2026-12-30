package vn.covie.location.api.dto;
import java.util.List;
public record ForwardGeocodingResponse(List<GeocodingPlaceResult> results, String attribution, String attributionUrl,
                                      String dataAttribution, String dataAttributionUrl) {
    public record GeocodingPlaceResult(String addressText, double latitude, double longitude) {}
}
