package vn.covie.supportcase.api;

import io.swagger.v3.oas.annotations.Parameter;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.covie.admin.security.AdminAccessPolicy;
import vn.covie.admin.security.AdminGroup;
import vn.covie.shared.idempotency.IdempotencyExecutor;
import vn.covie.supportcase.application.SupportCaseService;
import vn.covie.supportcase.application.SupportCaseService.AdminMessageRequest;
import vn.covie.supportcase.application.SupportCaseService.RefundAgreementRequest;
import vn.covie.supportcase.application.SupportCaseService.RefundConfirmationRequest;
import vn.covie.supportcase.application.SupportCaseService.ResolveSupportCaseRequest;
import vn.covie.supportcase.application.SupportCaseService.SupportCaseDetailResponse;
import vn.covie.supportcase.application.SupportCaseService.SupportCaseSummaryResponse;
import vn.covie.supportcase.application.SupportKnowledgeService;
import vn.covie.supportcase.application.SupportKnowledgeService.CannedReplyRequest;
import vn.covie.supportcase.application.SupportKnowledgeService.CannedReplyResponse;
import vn.covie.supportcase.application.SupportKnowledgeService.SupportFaqRequest;
import vn.covie.supportcase.application.SupportKnowledgeService.SupportFaqResponse;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminSupportCaseController {
    private final SupportCaseService cases;
    private final SupportKnowledgeService knowledge;
    private final AdminAccessPolicy adminAccess;
    private final IdempotencyExecutor idempotency;

    public AdminSupportCaseController(
            SupportCaseService cases,
            SupportKnowledgeService knowledge,
            AdminAccessPolicy adminAccess,
            IdempotencyExecutor idempotency) {
        this.cases = cases;
        this.knowledge = knowledge;
        this.adminAccess = adminAccess;
        this.idempotency = idempotency;
    }

    @GetMapping("/support-cases")
    public ResponseEntity<List<SupportCaseSummaryResponse>> list(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String q) {
        return noStore(cases.listForAdmin(status, q));
    }

    @GetMapping("/support-cases/{caseId}")
    public ResponseEntity<SupportCaseDetailResponse> detail(@PathVariable UUID caseId) {
        return noStore(cases.getForAdmin(caseId));
    }

    @PostMapping("/support-cases/{caseId}/messages")
    public ResponseEntity<SupportCaseDetailResponse> reply(
            @PathVariable UUID caseId,
            @Parameter(required = true) @RequestHeader(value = "Idempotency-Key", required = false) String key,
            @RequestBody AdminMessageRequest request) {
        var actor = adminAccess.requireAnyGroup(AdminGroup.SUPPORT);
        SupportCaseDetailResponse result = idempotency.execute(
                actor.userId(),
                "admin.support-case.reply:" + caseId,
                key,
                request,
                HttpStatus.OK.value(),
                SupportCaseDetailResponse.class,
                () -> cases.adminReply(caseId, request));
        return noStore(result);
    }

    @PostMapping("/support-cases/{caseId}/refund-agreement")
    public ResponseEntity<SupportCaseDetailResponse> refundAgreement(
            @PathVariable UUID caseId,
            @Parameter(required = true) @RequestHeader(value = "Idempotency-Key", required = false) String key,
            @RequestBody RefundAgreementRequest request) {
        var actor = adminAccess.requireAnyGroup(AdminGroup.SUPPORT);
        SupportCaseDetailResponse result = idempotency.execute(
                actor.userId(),
                "admin.support-case.refund-agree:" + caseId,
                key,
                request,
                HttpStatus.OK.value(),
                SupportCaseDetailResponse.class,
                () -> cases.recordRefundAgreement(caseId, request));
        return noStore(result);
    }

    @PostMapping("/support-cases/{caseId}/refund-confirmation")
    public ResponseEntity<SupportCaseDetailResponse> refundConfirmation(
            @PathVariable UUID caseId,
            @Parameter(required = true) @RequestHeader(value = "Idempotency-Key", required = false) String key,
            @RequestBody RefundConfirmationRequest request) {
        var actor = adminAccess.requireAnyGroup(AdminGroup.SUPPORT);
        SupportCaseDetailResponse result = idempotency.execute(
                actor.userId(),
                "admin.support-case.refund-confirm:" + caseId,
                key,
                request,
                HttpStatus.OK.value(),
                SupportCaseDetailResponse.class,
                () -> cases.recordRefundConfirmation(caseId, request));
        return noStore(result);
    }

    @PostMapping("/support-cases/{caseId}/resolve")
    public ResponseEntity<SupportCaseDetailResponse> resolve(
            @PathVariable UUID caseId,
            @Parameter(required = true) @RequestHeader(value = "Idempotency-Key", required = false) String key,
            @RequestBody ResolveSupportCaseRequest request) {
        var actor = adminAccess.requireAnyGroup(AdminGroup.SUPPORT);
        SupportCaseDetailResponse result = idempotency.execute(
                actor.userId(),
                "admin.support-case.resolve:" + caseId,
                key,
                request,
                HttpStatus.OK.value(),
                SupportCaseDetailResponse.class,
                () -> cases.resolveByAdmin(caseId, request));
        return noStore(result);
    }

    // --- FAQs (K06) ---
    @GetMapping("/support/faqs")
    public ResponseEntity<List<SupportFaqResponse>> listFaqs() {
        return noStore(knowledge.listAdminFaqs());
    }

    @PostMapping("/support/faqs")
    public ResponseEntity<SupportFaqResponse> createFaq(@RequestBody SupportFaqRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .cacheControl(CacheControl.noStore().cachePrivate())
                .body(knowledge.createFaq(request));
    }

    @PutMapping("/support/faqs/{faqId}")
    public ResponseEntity<SupportFaqResponse> updateFaq(
            @PathVariable UUID faqId,
            @RequestBody SupportFaqRequest request) {
        return noStore(knowledge.updateFaq(faqId, request));
    }

    @DeleteMapping("/support/faqs/{faqId}")
    public ResponseEntity<Void> deleteFaq(@PathVariable UUID faqId) {
        knowledge.deleteFaq(faqId);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore().cachePrivate()).build();
    }

    // --- Canned Replies (K07) ---
    @GetMapping("/support/canned-replies")
    public ResponseEntity<List<CannedReplyResponse>> listCannedReplies() {
        return noStore(knowledge.listCannedReplies());
    }

    @PostMapping("/support/canned-replies")
    public ResponseEntity<CannedReplyResponse> createCannedReply(@RequestBody CannedReplyRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .cacheControl(CacheControl.noStore().cachePrivate())
                .body(knowledge.createCannedReply(request));
    }

    @PutMapping("/support/canned-replies/{replyId}")
    public ResponseEntity<CannedReplyResponse> updateCannedReply(
            @PathVariable UUID replyId,
            @RequestBody CannedReplyRequest request) {
        return noStore(knowledge.updateCannedReply(replyId, request));
    }

    @DeleteMapping("/support/canned-replies/{replyId}")
    public ResponseEntity<Void> deleteCannedReply(@PathVariable UUID replyId) {
        knowledge.deleteCannedReply(replyId);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore().cachePrivate()).build();
    }

    private static <T> ResponseEntity<T> noStore(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore().cachePrivate()).body(body);
    }
}
