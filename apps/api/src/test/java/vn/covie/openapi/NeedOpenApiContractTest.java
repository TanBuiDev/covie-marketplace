package vn.covie.openapi;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import vn.covie.support.PostgresIntegrationTest;

@AutoConfigureMockMvc
class NeedOpenApiContractTest extends PostgresIntegrationTest {
    @Autowired MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void documentsCreatedStatusForNeedAndResponseCreation() throws Exception {
        var result = mockMvc.perform(get("/v3/api-docs")).andExpect(status().isOk()).andReturn();
        var paths = objectMapper.readTree(result.getResponse().getContentAsString()).path("paths");
        for (String path : java.util.List.of("/api/v1/me/need-requests", "/api/v1/need-requests/{needRequestId}/responses")) {
            assertThat(paths.path(path).path("post").path("responses").has("201"))
                    .as("%s returns ResponseEntity.created and must document 201", path).isTrue();
        }
    }

    @Test
    void documentsPlanSixNeedAndCheckoutContracts() throws Exception {
        String json = mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();

        JsonNode document = objectMapper.readTree(json);
        JsonNode paths = document.path("paths");
        assertThat(paths.fieldNames()).toIterable().contains(
                "/api/v1/me/need-requests",
                "/api/v1/me/need-requests/{needRequestId}",
                "/api/v1/me/need-requests/{needRequestId}/cancel",
                "/api/v1/me/need-requests/{needRequestId}/responses",
                "/api/v1/merchants/{merchantId}/need-requests",
                "/api/v1/need-requests/{needRequestId}/responses",
                "/api/v1/need-requests/{needRequestId}/responses/{responseId}",
                "/api/v1/need-requests/{needRequestId}/responses/{responseId}/withdraw",
                "/api/v1/checkouts/preview",
                "/api/v1/checkouts/commit");

        assertHeader(paths, "/api/v1/me/need-requests", "post", "Idempotency-Key");
        assertHeader(paths, "/api/v1/me/need-requests/{needRequestId}/cancel", "post", "Idempotency-Key");
        assertHeader(paths, "/api/v1/need-requests/{needRequestId}/responses", "post", "Idempotency-Key");
        assertHeader(paths, "/api/v1/need-requests/{needRequestId}/responses/{responseId}", "put", "If-Match");
        assertHeader(paths, "/api/v1/need-requests/{needRequestId}/responses/{responseId}/withdraw", "post", "Idempotency-Key");

        JsonNode sourceType = document.at("/components/schemas/CheckoutPreviewRequest/properties/sourceType/enum");
        assertThat(sourceType).isNotNull();
        assertThat(sourceType.toString()).contains("NEED_REQUEST");
        assertThat(json).contains(
                "CreateNeedRequest",
                "NeedDetailResponse",
                "NeedResponseResponse",
                "MerchantNeedCursorPage",
                "NeedResponseCursorPage");
    }

    @Test void documentsPrivateImagesAndOptionalComposerData() throws Exception {
        var doc=objectMapper.readTree(mockMvc.perform(get("/v3/api-docs")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        var paths=doc.path("paths");
        assertThat(paths.has("/api/v1/me/need-requests/composer-capabilities")).isTrue();
        assertThat(paths.has("/api/v1/me/need-requests/{needId}/images/{index}")).isTrue();
        assertThat(paths.has("/api/v1/merchants/{merchantId}/need-requests/{needId}/images/{index}")).isTrue();
        var create=doc.at("/components/schemas/CreateNeedRequest");
        assertThat(create.path("required").toString()).doesNotContain("listingKind","budgetMinVnd","desiredOn","referenceImages");
        assertThat(create.path("properties").has("referenceImages")).isTrue();
        var detail=doc.at("/components/schemas/NeedDetailResponse/properties");
        assertThat(detail.has("relatedOrders")).isTrue();
        assertThat(detail.has("hasMoreRelatedOrders")).isTrue();
        var summary=doc.at("/components/schemas/NeedSummaryResponse/properties");
        assertThat(summary.has("imageCount")).isTrue(); assertThat(summary.has("referenceImages")).isFalse();
    }

    private static void assertHeader(JsonNode paths, String path, String method, String headerName) {
        assertThat(paths.path(path).path(method).path("parameters").findValuesAsText("name"))
                .contains(headerName);
    }
}
