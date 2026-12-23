package vn.covie.catalog.api;

import java.io.IOException;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import vn.covie.admin.application.AdminCatalogReadService;
import vn.covie.auth.security.CurrentActorProvider;
import vn.covie.media.model.MediaAssetEntity;
import vn.covie.media.model.MediaPurpose;
import vn.covie.media.persistence.MediaAssetRepository;
import vn.covie.media.storage.CatalogU3Storage;
import vn.covie.media.storage.ObjectStorage;

@RestController
public class PrivateCatalogPreviewController {
    private final CurrentActorProvider actors;
    private final MediaAssetRepository assets;
    private final AdminCatalogReadService admin;
    private final ObjectStorage storage;

    public PrivateCatalogPreviewController(CurrentActorProvider actors, MediaAssetRepository assets,
            AdminCatalogReadService admin, ObjectStorage storage) {
        this.actors=actors; this.assets=assets; this.admin=admin; this.storage=storage;
    }

    @GetMapping("/api/v1/media/{imageId}/catalog-preview")
    public ResponseEntity<byte[]> ownerPreview(@PathVariable UUID imageId) throws IOException {
        var asset = assets.findByIdAndOwnerUserId(imageId, actors.currentActor().userId()).orElse(null);
        return preview(asset);
    }

    @GetMapping("/api/v1/admin/catalog-items/{itemId}/images/{imageId}")
    public ResponseEntity<byte[]> adminPreview(@PathVariable UUID itemId, @PathVariable UUID imageId) throws IOException {
        var item = admin.detail(itemId); // The same admin access and feature gates as the detail page.
        if (item.media().stream().noneMatch(m -> imageId.equals(m.id()))) return ResponseEntity.notFound().build();
        return preview(assets.findById(imageId).orElse(null));
    }

    private ResponseEntity<byte[]> preview(MediaAssetEntity asset) throws IOException {
        if (asset == null || !CatalogU3Storage.isCatalogKey(asset.getStorageKey())) return ResponseEntity.notFound().build();
        return CatalogImageController.readImage(asset, storage, MediaPurpose.CATALOG_IMAGE);
    }
}
