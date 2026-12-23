package vn.covie.catalog.api;

import java.io.IOException;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import vn.covie.catalog.application.CatalogDetailService;
import vn.covie.catalog.application.CatalogManagementQueryService;
import vn.covie.media.model.MediaAssetEntity;
import vn.covie.media.model.MediaPurpose;
import vn.covie.media.model.MediaStatus;
import vn.covie.media.persistence.MediaAssetRepository;
import vn.covie.media.storage.ObjectStorage;

/** Keep private objects behind the same visibility checks as their item. */
@RestController
public class CatalogImageController {
    private final CatalogDetailService catalog;
    private final CatalogManagementQueryService management;
    private final MediaAssetRepository assets;
    private final ObjectStorage storage;

    public CatalogImageController(CatalogDetailService catalog, CatalogManagementQueryService management,
            MediaAssetRepository assets, ObjectStorage storage) {
        this.catalog = catalog;
        this.management = management;
        this.assets = assets;
        this.storage = storage;
    }

    @GetMapping("/api/v1/catalog/items/{itemId}/images/{imageId}")
    public ResponseEntity<byte[]> catalogImage(@PathVariable UUID itemId, @PathVariable UUID imageId) throws IOException {
        var item = catalog.get(itemId, null, null, null, null);
        if (item.media().stream().noneMatch(m -> imageId.equals(m.id()))) return ResponseEntity.notFound().build();
        return image(imageId);
    }

    @GetMapping("/api/v1/merchants/{merchantId}/catalog-items/{itemId}/images/{imageId}")
    public ResponseEntity<byte[]> sellerImage(@PathVariable UUID merchantId, @PathVariable UUID itemId,
            @PathVariable UUID imageId) throws IOException {
        var item = management.get(merchantId, itemId);
        if (item.media().stream().noneMatch(m -> imageId.equals(m.id()))) return ResponseEntity.notFound().build();
        return image(imageId);
    }

    private ResponseEntity<byte[]> image(UUID imageId) throws IOException {
        return readImage(assets, storage, imageId, MediaPurpose.CATALOG_IMAGE);
    }

    static ResponseEntity<byte[]> readImage(MediaAssetRepository assets, ObjectStorage storage,
            UUID imageId, MediaPurpose purpose) throws IOException {
        return readImage(assets.findById(imageId).orElse(null), storage, purpose);
    }

    static ResponseEntity<byte[]> readImage(MediaAssetEntity asset, ObjectStorage storage,
            MediaPurpose purpose) throws IOException {
        if (asset == null || asset.getPurpose() != purpose || asset.getDeletedAt() != null
                || asset.getMediaStatus() != MediaStatus.READY || asset.getSizeBytes() < 1
                || asset.getSizeBytes() > 10 * 1024 * 1024
                || !Set.of("image/jpeg", "image/png", "image/webp").contains(asset.getMimeType())) {
            return ResponseEntity.notFound().build();
        }
        int size = (int) asset.getSizeBytes();
        try (var stream = storage.openRange(asset.getStorageKey(), 0, size - 1, size)) {
            byte[] bytes = stream.readNBytes(size);
            if (bytes.length != size) throw new IOException("Incomplete catalog image");
            return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                    .contentType(MediaType.parseMediaType(asset.getMimeType())).body(bytes);
        }
    }
}
