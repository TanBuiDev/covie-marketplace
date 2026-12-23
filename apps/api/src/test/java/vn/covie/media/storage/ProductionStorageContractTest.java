package vn.covie.media.storage;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.net.URI;
import java.time.Duration;
import org.junit.jupiter.api.Test;

class ProductionStorageContractTest {
    @Test
    void bindsOptionalInternalEndpointWithoutChangingThePresignerEndpoint() {
        var props = new org.springframework.boot.context.properties.source.MapConfigurationPropertySource();
        var binder = new org.springframework.boot.context.properties.bind.Binder(props);
        URI publicOrigin = URI.create("https://upload.covie.test");
        props.put("covie.storage.endpoint", publicOrigin.toString());
        props.put("covie.storage.internal-endpoint", "");
        var absent = binder.bind("covie.storage", StorageProperties.class).get();
        assertNull(absent.internalEndpoint());
        assertEquals(publicOrigin, absent.serverEndpoint());
        URI internalOrigin = URI.create("http://127.0.0.1:9000");
        props.put("covie.storage.internal-endpoint", internalOrigin.toString());
        var split = binder.bind("covie.storage", StorageProperties.class).get();
        assertEquals(internalOrigin, split.serverEndpoint());
        assertEquals(publicOrigin, split.endpoint());
    }

    @Test
    void internalEndpointIsOptInAndFailsClosedForUnsafeOverrides() {
        var external = URI.create("https://upload.covie.test");
        var base = URI.create("https://media.covie.test");
        var fallback = new StorageProperties("bucket", "us-east-1", external, base, true, Duration.ofMinutes(5), 1024, 5);
        assertEquals(external, fallback.serverEndpoint());
        var trusted = new StorageProperties("bucket", "us-east-1", external, base, true, Duration.ofMinutes(5),
                1024, 5, URI.create("https://s3.internal.test"));
        assertDoesNotThrow(() -> ProductionStorageValidator.validate(trusted));
        for (String invalid : new String[]{"file:///data", "http://elsewhere.test", "../minio",
                "https://user@storage.test", "http://127.0.0.1:9000/bucket", "https://storage.test?q=1",
                "https://storage.test#fragment", "http://127.0.0.1:65536"}) {
            assertThrows(IllegalArgumentException.class, () -> new StorageProperties("bucket", "us-east-1",
                    external, base, true, Duration.ofMinutes(5), 1024, 5, URI.create(invalid)), invalid);
        }
        var demo = new StorageProperties("bucket", "us-east-1", external, base, true, Duration.ofMinutes(5),
                1024, 5, URI.create("http://127.0.0.1:9000"));
        assertThrows(IllegalStateException.class, () -> ProductionStorageValidator.validate(demo));
        var loopbackTls = new StorageProperties("bucket", "us-east-1", external, base, true, Duration.ofMinutes(5),
                1024, 5, URI.create("https://127.0.0.2:9000"));
        assertThrows(IllegalStateException.class, () -> ProductionStorageValidator.validate(loopbackTls));
    }

    @Test
    void acceptsPrivateProductionShapedConfiguration() {
        StorageProperties p = new StorageProperties("covie-media", "ap-southeast-1", null,
                URI.create("https://media.covie.vn"), false, Duration.ofMinutes(10), 10L * 1024 * 1024, 20);
        assertDoesNotThrow(() -> ProductionStorageValidator.validate(p));
    }

    @Test
    void rejectsLocalEndpointOrNonHttpsPublicUrl() {
        StorageProperties local = new StorageProperties("covie-media", "ap-southeast-1", URI.create("http://localhost:9000"),
                URI.create("http://localhost:9000/covie-media"), true, Duration.ofMinutes(10), 10L * 1024 * 1024, 20);
        assertThrows(IllegalStateException.class, () -> ProductionStorageValidator.validate(local));
    }

    @Test
    void rejectsPresignTtlAboveTenMinutes() {
        StorageProperties p = new StorageProperties("covie-media", "ap-southeast-1", null,
                URI.create("https://media.covie.vn"), false, Duration.ofMinutes(11), 10L * 1024 * 1024, 20);
        assertThrows(IllegalStateException.class, () -> ProductionStorageValidator.validate(p));
    }

    @Test
    void rejectsHttpsPublicUrlWithoutAHost() {
        StorageProperties p = new StorageProperties("covie-media", "ap-southeast-1", null,
                URI.create("https:/media"), false, Duration.ofMinutes(10), 1024, 20);
        assertThrows(IllegalStateException.class, () -> ProductionStorageValidator.validate(p));
    }

    @Test
    void rejectsHttpsIpv6LoopbackEndpoint() {
        StorageProperties p = new StorageProperties("covie-media", "ap-southeast-1", URI.create("https://[::1]:9000"),
                URI.create("https://media.covie.vn"), false, Duration.ofMinutes(10), 1024, 20);
        assertThrows(IllegalStateException.class, () -> ProductionStorageValidator.validate(p));
    }

    @Test
    void rejectsExpandedLoopbackAndPreservesNonLoopbackIpv6Endpoint() {
        StorageProperties loopback = new StorageProperties("covie-media", "ap-southeast-1",
                URI.create("https://[0:0:0:0:0:0:0:1]:9000"), URI.create("https://media.covie.vn"),
                false, Duration.ofMinutes(10), 1024, 20);
        assertThrows(IllegalStateException.class, () -> ProductionStorageValidator.validate(loopback));
        StorageProperties remote = new StorageProperties("covie-media", "ap-southeast-1",
                URI.create("https://[2001:db8::10]:9000"), URI.create("https://media.covie.vn"),
                false, Duration.ofMinutes(10), 1024, 20);
        assertDoesNotThrow(() -> ProductionStorageValidator.validate(remote));
    }
}
