package vn.covie.supportcase.api;

import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.covie.supportcase.application.SupportKnowledgeService;
import vn.covie.supportcase.application.SupportKnowledgeService.SupportFaqResponse;

@RestController
@RequestMapping("/api/v1/support")
public class PublicSupportFaqController {
    private final SupportKnowledgeService knowledge;

    public PublicSupportFaqController(SupportKnowledgeService knowledge) {
        this.knowledge = knowledge;
    }

    @GetMapping("/faqs")
    public ResponseEntity<List<SupportFaqResponse>> publicFaqs() {
        return ResponseEntity.ok(knowledge.listPublicFaqs());
    }
}
