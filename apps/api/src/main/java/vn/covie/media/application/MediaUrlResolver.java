package vn.covie.media.application;

import java.net.URI;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import vn.covie.media.model.MediaAssetEntity;
import vn.covie.media.model.MediaPurpose;
import vn.covie.media.model.MediaStatus;
import vn.covie.media.storage.CatalogU3Storage;
import vn.covie.media.storage.StorageProperties;

@Component
public class MediaUrlResolver {
    private final StorageProperties properties;
    private final CatalogVideoUploadPolicy videos;
    private final URI applicationOrigin;

    public MediaUrlResolver(StorageProperties properties, CatalogVideoUploadPolicy videos,
            @Value("${covie.production.public-url:${COVIE_PUBLIC_URL:}}") String applicationOrigin) {
        this.properties = properties;
        this.videos = videos;
        // With no configured public origin, return a root-relative same-origin URL, never a request Host.
        this.applicationOrigin = URI.create(applicationOrigin);
    }
    public boolean catalogVideoEnabled() { return videos.enabled(); }
    public boolean includeCatalogMedia(MediaAssetEntity media) {
        return media.getPurpose()!=MediaPurpose.CATALOG_VIDEO || (videos.enabled() && media.getDeletedAt()==null);
    }
    private boolean privateCatalog(MediaAssetEntity media) {
        if (media.getMediaStatus() != MediaStatus.READY) throw new IllegalStateException("Only READY media has public URL");
        return media.getPurpose() == MediaPurpose.CATALOG_IMAGE && CatalogU3Storage.isCatalogKey(media.getStorageKey());
    }
    public URI publicCatalogImage(UUID itemId, UUID imageId, String storageKey) {
        return CatalogU3Storage.isCatalogKey(storageKey)
                ? applicationOrigin.resolve("/api/v1/catalog/items/" + itemId + "/images/" + imageId)
                : legacyUrl(storageKey);
    }
    public URI publicItemMedia(UUID itemId, MediaAssetEntity asset) {
        return privateCatalog(asset) ? publicCatalogImage(itemId, asset.getId(), asset.getStorageKey()) : publicUrl(asset);
    }
    public URI merchantItemMedia(UUID merchantId, UUID itemId, MediaAssetEntity asset) {
        return privateCatalog(asset) ? applicationOrigin.resolve("/api/v1/merchants/" + merchantId
                + "/catalog-items/" + itemId + "/images/" + asset.getId()) : publicUrl(asset);
    }
    public URI adminItemMedia(UUID itemId, MediaAssetEntity asset) {
        return privateCatalog(asset) ? applicationOrigin.resolve("/api/v1/admin/catalog-items/" + itemId
                + "/images/" + asset.getId()) : publicUrl(asset);
    }
    public URI publicUrl(MediaAssetEntity media) {
        if (privateCatalog(media)) {
            // Completion may precede attachment to any listing. This endpoint verifies the current owner.
            return applicationOrigin.resolve("/api/v1/media/" + media.getId() + "/catalog-preview");
        }
        if (media.getPurpose()==MediaPurpose.CATALOG_VIDEO) {
            videos.requireEnabled();
            return videos.contentUrl(media.getId());
        }
        return legacyUrl(media.getStorageKey());
    }
    private URI legacyUrl(String key) {
        if (properties.publicBaseUrl() == null) throw new IllegalStateException("Media public base URL is not configured");
        String base = properties.publicBaseUrl().toString().replaceAll("/+$", "");
        return URI.create(base + "/" + key);
    }
}
