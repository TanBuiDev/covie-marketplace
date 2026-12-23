package vn.covie.media.storage;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Arrays;
import org.junit.jupiter.api.Test;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.*;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import vn.covie.media.model.MediaPurpose;

class CatalogU3StorageTest {
    private static final StorageProperties LEGACY =
            new StorageProperties("local-media", "us-east-1", null, null, true, Duration.ofMinutes(5), 1000, 4);

    @Test void providerSignsOnlyUsPathStyleAndRequiredWriteOnceHeadersWithoutContactingProvider() {
        try (var u3 = CatalogU3Storage.configure("catalog-fixture", "local-test-id", "local-test-secret", true)) {
            var store = new S3ObjectStorage(LEGACY, mock(S3Client.class), mock(S3Presigner.class), u3);
            for (var purpose : MediaPurpose.values()) {
                String expected = purpose == MediaPurpose.CATALOG_IMAGE ? "u3-catalog/users/fixture/photo.jpg" : "users/fixture/photo.jpg";
                assertThat(u3.newKey(purpose, "users/fixture/photo.jpg")).isEqualTo(expected);
            }
            var upload = store.presignPut("u3-catalog/users/fixture/photo.jpg", "image/jpeg", 42, Duration.ofMinutes(2));
            assertThat(upload.url().getScheme()).isEqualTo("https");
            assertThat(upload.url().getHost()).isEqualTo("u3.altare.global");
            assertThat(upload.url().getPath()).isEqualTo("/catalog-fixture/u3-catalog/users/fixture/photo.jpg");
            var query = Arrays.stream(upload.url().getRawQuery().split("&")).filter(q -> q.startsWith("X-Amz-Credential="))
                    .map(q -> URLDecoder.decode(q, StandardCharsets.UTF_8)).findFirst().orElseThrow();
            assertThat(query).contains("/auto/s3/aws4_request");
            assertThat(upload.requiredHeaders()).containsEntry("If-None-Match", "*").containsEntry("Content-Type", "image/jpeg");
        }
    }

    @Test void invalidConfigurationAndUnavailableBackendFailClosed() {
        assertThatThrownBy(() -> CatalogU3Storage.configure("", "", "", true)).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> CatalogU3Storage.configure("catalog-fixture", "fixture", "", false)).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> CatalogU3Storage.configure("https://elsewhere.test", "id", "secret", true)).isInstanceOf(IllegalStateException.class);
        var legacy = mock(S3Client.class);
        var store = new S3ObjectStorage(LEGACY, legacy, mock(S3Presigner.class));
        assertThatThrownBy(() -> store.head("u3-catalog/users/fixture.jpg")).isInstanceOf(IllegalStateException.class);
        verifyNoInteractions(legacy);
    }

    @Test void deniedAndMissingBucketNeverFallBackOrReadLegacyObject() {
        var legacy = mock(S3Client.class);
        var privateClient = mock(S3Client.class);
        var target = new CatalogU3Storage("catalog-fixture", privateClient, mock(S3Presigner.class), false);
        var store = new S3ObjectStorage(LEGACY, legacy, mock(S3Presigner.class), target);
        for (int status : new int[]{403, 404}) {
            var ex = S3Exception.builder().statusCode(status).message("catalog fixture unavailable").build();
            when(privateClient.headObject(any(HeadObjectRequest.class))).thenThrow(ex);
            assertThatThrownBy(() -> store.head("u3-catalog/users/fixture.jpg")).isSameAs(ex);
            reset(privateClient);
        }
        verifyNoInteractions(legacy);
    }
}
