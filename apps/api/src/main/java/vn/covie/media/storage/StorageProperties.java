package vn.covie.media.storage;

import java.net.URI;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.ConstructorBinding;

@ConfigurationProperties(prefix = "covie.storage")
public record StorageProperties(
        String bucket,
        String region,
        URI endpoint,
        URI publicBaseUrl,
        boolean forcePathStyle,
        Duration uploadUrlTtl,
        long maxImageBytes,
        int maxPendingUploadsPerUser,
        URI internalEndpoint) {
    @ConstructorBinding
    public StorageProperties {
        if (internalEndpoint != null) {
            String host = internalEndpoint.getHost();
            boolean localHttp = "http".equalsIgnoreCase(internalEndpoint.getScheme())
                    && ("127.0.0.1".equals(host) || "[::1]".equals(host));
            if ((!localHttp && !"https".equalsIgnoreCase(internalEndpoint.getScheme())) || host == null
                    || internalEndpoint.getRawUserInfo() != null || internalEndpoint.getRawQuery() != null
                    || internalEndpoint.getRawFragment() != null || internalEndpoint.getPort() == 0
                    || internalEndpoint.getPort() > 65535 || !("".equals(internalEndpoint.getRawPath())
                    || "/".equals(internalEndpoint.getRawPath()))) {
                throw new IllegalArgumentException("Invalid covie.storage.internal-endpoint; use an HTTPS origin or numeric loopback HTTP.");
            }
        }
    }

    public StorageProperties(String bucket, String region, URI endpoint, URI publicBaseUrl, boolean forcePathStyle,
                             Duration uploadUrlTtl, long maxImageBytes, int maxPendingUploadsPerUser) {
        this(bucket, region, endpoint, publicBaseUrl, forcePathStyle, uploadUrlTtl, maxImageBytes, maxPendingUploadsPerUser, null);
    }

    URI serverEndpoint() { return internalEndpoint == null ? endpoint : internalEndpoint; }

    public long maxVideoBytes() { return 50L * 1024 * 1024; }
}
