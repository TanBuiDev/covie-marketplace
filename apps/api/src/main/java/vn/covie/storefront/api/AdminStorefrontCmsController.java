package vn.covie.storefront.api;

import io.swagger.v3.oas.annotations.Parameter;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.covie.shared.concurrency.VersionPrecondition;
import vn.covie.storefront.application.StorefrontCmsService;
import vn.covie.storefront.application.StorefrontCmsService.AdminStorefrontCmsResponse;
import vn.covie.storefront.application.StorefrontCmsService.CmsBlockResponse;
import vn.covie.storefront.application.StorefrontCmsService.SeoConfigResponse;
import vn.covie.storefront.application.StorefrontCmsService.UpdateCmsBlockRequest;
import vn.covie.storefront.application.StorefrontCmsService.UpdateSeoConfigRequest;

@RestController
@RequestMapping("/api/v1/admin/storefront-cms")
public class AdminStorefrontCmsController {
    private final StorefrontCmsService cms;

    public AdminStorefrontCmsController(StorefrontCmsService cms) {
        this.cms = cms;
    }

    @GetMapping
    public ResponseEntity<AdminStorefrontCmsResponse> getAll() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore().cachePrivate())
                .body(cms.adminSnapshot());
    }

    @PutMapping("/blocks/{slotKey}")
    public ResponseEntity<CmsBlockResponse> updateBlock(
            @PathVariable String slotKey,
            @Parameter(required = true) @RequestHeader(value = "If-Match", required = false) String ifMatch,
            @RequestBody UpdateCmsBlockRequest request) {
        CmsBlockResponse saved = cms.updateBlock(slotKey, ifMatch, request);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore().cachePrivate())
                .eTag(VersionPrecondition.format(saved.version()))
                .body(saved);
    }

    @PutMapping("/seo")
    public ResponseEntity<SeoConfigResponse> updateSeo(
            @Parameter(required = true) @RequestHeader(value = "If-Match", required = false) String ifMatch,
            @RequestBody UpdateSeoConfigRequest request) {
        SeoConfigResponse saved = cms.updateSeo(ifMatch, request);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore().cachePrivate())
                .eTag(VersionPrecondition.format(saved.version()))
                .body(saved);
    }
}
