package vn.covie.media.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.covie.media.model.MediaAssetEntity;
import vn.covie.media.model.MediaPurpose;
import vn.covie.media.storage.StorageProperties;

class PrivateCatalogMediaUrlTest {
    private final UUID merchant = UUID.randomUUID(), item = UUID.randomUUID(), image = UUID.randomUUID();
    private static final String CDN = "https://legacy-media.test";
    private MediaUrlResolver urls(String origin) {
        return new MediaUrlResolver(new StorageProperties("media","test",null,URI.create(CDN),true,
                Duration.ofMinutes(10),1000,10),mock(CatalogVideoUploadPolicy.class),origin);
    }
    private MediaAssetEntity pending(MediaPurpose purpose, String key) {
        return MediaAssetEntity.pending(image,UUID.randomUUID(),key,purpose,"image/jpeg",4,
                Instant.now().plusSeconds(600),Instant.now());
    }
    @Test void contextualLinksStayOnApplicationOriginAndKeepReservedKeyPrivate() {
        var media = pending(MediaPurpose.CATALOG_IMAGE,"u3-catalog/catalog/fixture.jpg");
        media.markReady(Instant.now());
        for (String origin : List.of("", "https://shop.example.test")) {
            var urls=urls(origin);
            assertThat(urls.publicUrl(media)).isEqualTo(URI.create(origin+"/api/v1/media/"+image+"/catalog-preview"));
            assertThat(urls.publicCatalogImage(item,image,media.getStorageKey())).isEqualTo(
                    URI.create(origin+"/api/v1/catalog/items/"+item+"/images/"+image));
            assertThat(urls.publicItemMedia(item,media)).isEqualTo(urls.publicCatalogImage(item,image,media.getStorageKey()));
            assertThat(urls.merchantItemMedia(merchant,item,media)).isEqualTo(
                    URI.create(origin+"/api/v1/merchants/"+merchant+"/catalog-items/"+item+"/images/"+image));
            assertThat(urls.adminItemMedia(item,media)).isEqualTo(URI.create(origin+"/api/v1/admin/catalog-items/"+item+"/images/"+image));
        }
    }
    @Test void legacyKeysKeepOriginalUrlsAndPendingCatalogIsNeverExposed() {
        var urls=urls("");
        for (var purpose : List.of(MediaPurpose.CATALOG_IMAGE,MediaPurpose.USER_AVATAR,MediaPurpose.MERCHANT_LOGO,
                MediaPurpose.MERCHANT_COVER,MediaPurpose.MERCHANT_CONTACT_QR,MediaPurpose.AD_BANNER)) {
            var media=pending(purpose,"uploads/fixture.jpg");
            media.markReady(Instant.now());
            assertThat(urls.publicUrl(media)).isEqualTo(URI.create(CDN+"/uploads/fixture.jpg"));
        }
        var pending=pending(MediaPurpose.CATALOG_IMAGE,"u3-catalog/catalog/fixture.jpg");
        assertThatThrownBy(()->urls.publicItemMedia(item,pending)).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(()->urls.merchantItemMedia(merchant,item,pending)).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(()->urls.adminItemMedia(item,pending)).isInstanceOf(IllegalStateException.class);
    }
}
