package vn.covie.needs.api;

import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.web.bind.annotation.*;
import vn.covie.auth.security.CurrentActorProvider;
import vn.covie.needs.application.NeedMatchingService;
import vn.covie.needs.persistence.NeedPostData;
import vn.covie.needs.persistence.NeedRequestRepository;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

@RestController
@RequestMapping("/api/v1")
@Transactional(readOnly=true, isolation=Isolation.REPEATABLE_READ)
public class NeedReferenceImageController {
    private final CurrentActorProvider actors;
    private final NeedRequestRepository needs;
    private final NeedMatchingService matching;
    private final NeedPostData posts;
    public NeedReferenceImageController(CurrentActorProvider actors, NeedRequestRepository needs,
            NeedMatchingService matching, NeedPostData posts) {
        this.actors=actors; this.needs=needs; this.matching=matching; this.posts=posts;
    }

    @GetMapping(value="/me/need-requests/{needId}/images/{index}", produces=MediaType.IMAGE_JPEG_VALUE)
    public ResponseEntity<byte[]> buyer(@PathVariable UUID needId, @PathVariable int index) {
        if (!needs.existsByIdAndBuyerUserId(needId,actors.currentActor().userId())) throw missing();
        return image(needId,index);
    }

    @GetMapping(value="/merchants/{merchantId}/need-requests/{needId}/images/{index}", produces=MediaType.IMAGE_JPEG_VALUE)
    public ResponseEntity<byte[]> seller(@PathVariable UUID merchantId,@PathVariable UUID needId,
            @PathVariable int index,@RequestParam UUID locationId) {
        if (!matching.canViewNeedAtLocation(merchantId,needId,locationId)) throw missing();
        return image(needId,index);
    }
    private ResponseEntity<byte[]> image(UUID needId,int index) {
        byte[] jpeg=posts.image(needId,index);
        if (jpeg==null) throw missing();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header(HttpHeaders.VARY,"Cookie, Authorization")
                .header("X-Content-Type-Options","nosniff").contentType(MediaType.IMAGE_JPEG).body(jpeg);
    }
    private static ApiException missing() {
        return new ApiException(ErrorCode.RESOURCE_NOT_FOUND,HttpStatus.NOT_FOUND,"Resource not found.");
    }
}
