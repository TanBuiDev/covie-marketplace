package vn.covie.media.storage;

import java.net.URI;
import org.springframework.util.StringUtils;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import vn.covie.media.model.MediaPurpose;

/** Independent, bucket-scoped U3 gateway connection. Existing and non-catalog objects stay on legacy storage. */
public final class CatalogU3Storage implements AutoCloseable {
    static final String PREFIX = "u3-catalog/";
    static final URI ENDPOINT = URI.create("https://u3.altare.global");
    private final String bucket;
    private final S3Client client;
    private final S3Presigner signer;
    private final boolean newUploads;

    CatalogU3Storage(String bucket, S3Client client, S3Presigner signer, boolean newUploads) {
        this.bucket = bucket;
        this.client = client;
        this.signer = signer;
        this.newUploads = newUploads;
    }

    public static CatalogU3Storage unconfigured() { return new CatalogU3Storage(null, null, null, false); }

    static CatalogU3Storage configure(String bucket, String access, String secret, boolean newUploads) {
        if (!StringUtils.hasText(bucket) && !StringUtils.hasText(access) && !StringUtils.hasText(secret) && !newUploads)
            return unconfigured();
        if (bucket == null || !bucket.matches("[a-z0-9][a-z0-9-]{1,61}[a-z0-9]")
                || !StringUtils.hasText(access) || !StringUtils.hasText(secret)) {
            throw new IllegalStateException("Incomplete or invalid catalog U3 configuration.");
        }
        var credentials = StaticCredentialsProvider.create(AwsBasicCredentials.create(access, secret));
        var region = Region.of("auto");
        var pathStyle = S3Configuration.builder().pathStyleAccessEnabled(true).build();
        var client = S3Client.builder().endpointOverride(ENDPOINT).region(region).serviceConfiguration(pathStyle)
                .credentialsProvider(credentials).build();
        try {
            var signer = S3Presigner.builder().endpointOverride(ENDPOINT).region(region).serviceConfiguration(pathStyle)
                    .credentialsProvider(credentials).build();
            return new CatalogU3Storage(bucket, client, signer, newUploads);
        } catch (RuntimeException error) {
            client.close();
            throw error;
        }
    }

    public static boolean isCatalogKey(String key) { return key != null && key.startsWith(PREFIX); }

    public String newKey(MediaPurpose purpose, String serverGeneratedKey) {
        return newUploads && purpose == MediaPurpose.CATALOG_IMAGE ? PREFIX + serverGeneratedKey : serverGeneratedKey;
    }

    String bucket() {
        if (bucket == null) throw new IllegalStateException("Catalog U3 storage unavailable.");
        return bucket;
    }
    S3Client client() { bucket(); return client; }
    S3Presigner signer() { bucket(); return signer; }

    @Override public void close() {
        try { if (signer != null) signer.close(); }
        finally { if (client != null) client.close(); }
    }
}