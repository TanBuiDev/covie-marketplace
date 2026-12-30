package vn.covie.location.api.dto;

public record ReverseGeocodingResponse(String addressText, String attribution, String attributionUrl, String dataAttribution, String dataAttributionUrl) {
    public ReverseGeocodingResponse(String addressText, String attribution, String attributionUrl) {
        this(addressText,attribution,attributionUrl,null,null);
    }
}
