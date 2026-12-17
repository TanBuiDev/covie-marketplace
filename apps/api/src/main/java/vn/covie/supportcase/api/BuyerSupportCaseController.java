package vn.covie.supportcase.api;

import io.swagger.v3.oas.annotations.Parameter;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.covie.auth.security.CurrentActorProvider;
import vn.covie.shared.idempotency.IdempotencyExecutor;
import vn.covie.supportcase.application.SupportCaseService;
import vn.covie.supportcase.application.SupportCaseService.ComplaintEligibilityResponse;
import vn.covie.supportcase.application.SupportCaseService.OpenSupportCaseRequest;
import vn.covie.supportcase.application.SupportCaseService.ReplySupportCaseRequest;
import vn.covie.supportcase.application.SupportCaseService.SupportCaseDetailResponse;
import vn.covie.supportcase.application.SupportCaseService.SupportCaseSummaryResponse;

@RestController
@RequestMapping("/api/v1/me")
public class BuyerSupportCaseController {
    private final SupportCaseService cases;
    private final CurrentActorProvider actors;
    private final IdempotencyExecutor idempotency;

    public BuyerSupportCaseController(
            SupportCaseService cases,
            CurrentActorProvider actors,
            IdempotencyExecutor idempotency) {
        this.cases = cases;
        this.actors = actors;
        this.idempotency = idempotency;
    }

    @GetMapping("/orders/{orderId}/complaint-eligibility")
    public ResponseEntity<ComplaintEligibilityResponse> eligibility(@PathVariable UUID orderId) {
        return noStore(cases.checkEligibilityForBuyer(orderId));
    }

    @GetMapping("/support-cases")
    public ResponseEntity<List<SupportCaseSummaryResponse>> list() {
        return noStore(cases.listForBuyer());
    }

    @GetMapping("/support-cases/{caseId}")
    public ResponseEntity<SupportCaseDetailResponse> detail(@PathVariable UUID caseId) {
        return noStore(cases.getForBuyer(caseId));
    }

    @PostMapping("/support-cases")
    public ResponseEntity<SupportCaseDetailResponse> open(
            @Parameter(required = true) @RequestHeader(value = "Idempotency-Key", required = false) String key,
            @RequestBody OpenSupportCaseRequest request) {
        var actor = actors.currentActor();
        String scope = "buyer.support-case.open:" + (request == null || request.orderId() == null ? "missing" : request.orderId());
        SupportCaseDetailResponse result = idempotency.execute(
                actor.userId(),
                scope,
                key,
                request,
                HttpStatus.CREATED.value(),
                SupportCaseDetailResponse.class,
                () -> cases.openByBuyer(request));
        return ResponseEntity.status(HttpStatus.CREATED)
                .cacheControl(CacheControl.noStore().cachePrivate())
                .body(result);
    }

    @PostMapping("/support-cases/{caseId}/messages")
    public ResponseEntity<SupportCaseDetailResponse> reply(
            @PathVariable UUID caseId,
            @Parameter(required = true) @RequestHeader(value = "Idempotency-Key", required = false) String key,
            @RequestBody ReplySupportCaseRequest request) {
        var actor = actors.currentActor();
        SupportCaseDetailResponse result = idempotency.execute(
                actor.userId(),
                "buyer.support-case.reply:" + caseId,
                key,
                request,
                HttpStatus.OK.value(),
                SupportCaseDetailResponse.class,
                () -> cases.buyerReply(caseId, request));
        return noStore(result);
    }

    private static <T> ResponseEntity<T> noStore(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore().cachePrivate()).body(body);
    }
}
