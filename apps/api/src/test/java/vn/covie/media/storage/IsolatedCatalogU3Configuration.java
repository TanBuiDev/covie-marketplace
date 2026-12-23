package vn.covie.media.storage;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

@TestConfiguration
public class IsolatedCatalogU3Configuration {
    public static final String BUCKET = "u3-catalog-entry-test";

    @Bean(destroyMethod = "") @Primary
    CatalogU3Storage fixtureU3Storage(S3Client client, S3Presigner signer) {
        // Borrow the isolated Testcontainers clients; their owning beans close them.
        return new CatalogU3Storage(BUCKET, client, signer, true);
    }
}
