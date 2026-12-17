package vn.covie.storefront.api;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.covie.storefront.application.StorefrontCmsService;
import vn.covie.storefront.application.StorefrontCmsService.PublicStorefrontCmsResponse;

@RestController
@RequestMapping("/api/v1/storefront")
public class StorefrontCmsController {
    private final StorefrontCmsService cms;

    public StorefrontCmsController(StorefrontCmsService cms) {
        this.cms = cms;
    }

    @GetMapping("/cms")
    public ResponseEntity<PublicStorefrontCmsResponse> publicCms() {
        return ResponseEntity.ok(cms.publicSnapshot());
    }
}
