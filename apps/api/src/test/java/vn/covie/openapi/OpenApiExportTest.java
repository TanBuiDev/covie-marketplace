package vn.covie.openapi;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import vn.covie.support.PostgresIntegrationTest;

@AutoConfigureMockMvc
class OpenApiExportTest extends PostgresIntegrationTest {
    @Test void batchAndDraftContractsReflectTheirDistinctShapesAndActualHttpResults() throws Exception {
        var spec=objectMapper.readTree(mockMvc.perform(get("/v3/api-docs")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        var paths=spec.path("paths");
        var schemas=spec.path("components").path("schemas");
        var commit=paths.path("/api/v1/checkouts/batch/commit").path("post");
        var result=paths.path("/api/v1/checkouts/batch/result").path("get");
        // Public operation names are part of the generated client's API; never renumber pre-existing operations.
        assertThat(paths.at("/~1api~1v1~1me~1carts~1{cartId}/get/operationId").asText()).isEqualTo("get_6");
        assertThat(commit.path("operationId").asText()).isEqualTo("commitCheckoutBatch");
        assertThat(result.path("operationId").asText()).isEqualTo("getCheckoutBatchReceipt");
        assertThat(commit.path("responses").has("201")).isTrue();
        for (String code : List.of("200","202","404")) assertThat(result.path("responses").has(code)).isTrue();
        for (var operation:List.of(commit,result)) assertRequiredHeader(operation,"Idempotency-Key");
        for (String op : List.of("get","put","delete")) {
            assertRequiredHeader(paths.path("/api/v1/me/checkout-drafts/{draftId}").path(op),"X-Checkout-Draft-Owner");
        }
        var batch=schemas.path("BatchCheckoutCommitGroup").path("properties");
        var draft=schemas.path("CheckoutDraftGroup").path("properties");
        assertThat(batch.has("checkoutToken")).isTrue();
        assertThat(draft.has("checkoutToken")).isFalse();
        assertThat(draft.has("cartItemIds")).isTrue();
        assertThat(schemas.path("BatchCheckoutCommitRequest").at("/properties/groups/items/$ref").asText())
                .endsWith("/BatchCheckoutCommitGroup");
        assertThat(schemas.path("CheckoutDraft").at("/properties/groups/items/$ref").asText())
                .endsWith("/CheckoutDraftGroup");
    }

    @Test void geocodingDoesNotOverwriteBillingSchema() throws Exception {
        var spec=objectMapper.readTree(mockMvc.perform(get("/v3/api-docs")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        var schemas=spec.path("components").path("schemas");
        var legacyBilling=schemas.path("Result").path("properties");
        assertThat(legacyBilling.has("newlyGranted")).isTrue();
        assertThat(legacyBilling.has("validUntil")).isTrue();
        assertThat(legacyBilling.has("latitude")).isFalse();
        assertThat(schemas.path("ForwardGeocodingResponse").at("/properties/results/items/$ref").asText())
                .endsWith("/GeocodingPlaceResult");
        var place=schemas.path("GeocodingPlaceResult").path("properties");
        for (String field : List.of("addressText","latitude","longitude")) assertThat(place.has(field)).isTrue();

        var paths=spec.path("paths");
        String base="/api/v1/me/addresses";
        assertThat(paths.path(base+"/reverse-geocode").path("get").path("operationId").asText()).isEqualTo("reverse");
        assertThat(paths.path(base+"/geocoding/capabilities").path("get").path("operationId").asText())
                .isEqualTo("addressGeocodingCapabilities");
        assertThat(paths.path(base+"/geocoding/reverse").path("post").path("operationId").asText())
                .isEqualTo("addressReverseGeocode");
        assertThat(paths.path(base+"/geocoding/search").path("post").path("operationId").asText())
                .isEqualTo("addressForwardGeocode");
    }

    @Test void catalogSummariesAdvertiseStockAvailability() throws Exception {
        var document=objectMapper.readTree(mockMvc.perform(get("/v3/api-docs")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        var schemas=document.path("components").path("schemas");
        for (String name : List.of("Watch", "FavoriteItemSummaryResponse", "ShoppingCard")) {
            assertThat(schemas.path(name).path("properties").path("variantId").path("format").asText())
                    .as(name + " variantId").isEqualTo("uuid");
            assertThat(schemas.path(name).path("properties").path("locationId").path("format").asText())
                    .as(name + " locationId").isEqualTo("uuid");
        }
        for (String name : List.of("CatalogItemSummaryResponse", "PublicMerchantCatalogItemResponse", "NearbyHit")) {
            assertThat(schemas.path(name).path("properties").path("inStock").path("type").asText())
                    .as(name + " inStock").isEqualTo("boolean");
        }
    }

    @Test void sellerDecisionReasonIsAnOptionalReadOnlyCode() throws Exception {
        var document=objectMapper.readTree(mockMvc.perform(get("/v3/api-docs")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        var schema=document.path("components").path("schemas").path("CatalogItemManagementDetailResponse");
        var reason=schema.path("properties").path("moderationReasonCode");
        assertThat(reason.path("type").asText()).isEqualTo("string");
        assertThat(reason.path("maxLength").asInt()).isEqualTo(60);
        assertThat(reason.path("readOnly").asBoolean()).isTrue();
        assertThat(schema.path("required").toString()).doesNotContain("moderationReasonCode");
        assertThat(schema.path("properties").has("moderationNote")).isFalse();
    }
    @Test void adminSummaryExposesActualCaptionPresenceOnly() throws Exception {
        var document=objectMapper.readTree(mockMvc.perform(get("/v3/api-docs")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        var properties=document.path("components").path("schemas").path("AdminCatalogItemSummaryResponse").path("properties");
        assertThat(properties.path("hasCaption").path("type").asText()).isEqualTo("boolean");
        assertThat(properties.has("socialCaption")).isFalse();
        assertThat(properties.path("hasVideo").path("type").asText()).isEqualTo("boolean");
    }
    @Test void activityLimitIsAnIntegerAndTypeIsRequired() throws Exception {
        var document=objectMapper.readTree(mockMvc.perform(get("/v3/api-docs")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        var parameters=document.path("paths").path("/api/v1/me/social/activity").path("get").path("parameters");
        assertThat(parameters.size()).isEqualTo(3);
        for (var parameter : parameters) {
            if (parameter.path("name").asText().equals("limit")) {
                var schema=parameter.path("schema");
                assertThat(schema.path("type").asText()).isEqualTo("integer");
                assertThat(schema.path("default").isInt()).isTrue();
                assertThat(schema.path("default").asInt()).isEqualTo(20);
                assertThat(schema.path("minimum").asInt()).isEqualTo(1);
                assertThat(schema.path("maximum").asInt()).isEqualTo(50);
            }
            if (parameter.path("name").asText().equals("type")) assertThat(parameter.path("required").asBoolean()).isTrue();
        }
    }
    @Autowired
    MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void previewAndAdminMediaKeepSeparateOpenApiContracts() throws Exception {
        var document=objectMapper.readTree(mockMvc.perform(get("/v3/api-docs")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        var schemas=document.path("components").path("schemas");
        var parameters=document.path("paths").path("/api/v1/catalog/social-previews").path("get").path("parameters");
        assertThat(parameters.size()).isEqualTo(1);
        var batch=parameters.get(0);
        assertThat(batch.path("name").asText()).isEqualTo("itemIds");
        assertThat(batch.path("required").asBoolean()).isTrue();
        assertThat(batch.path("schema").path("minItems").asInt()).isEqualTo(1);
        assertThat(batch.path("schema").path("maxItems").asInt()).isEqualTo(40);
        String adminRef=schemas.path("AdminCatalogItemDetailResponse").path("properties").path("media").path("items").path("$ref").asText();
        String previewRef=schemas.path("SocialItemPreview").path("properties").path("media").path("items").path("$ref").asText();
        assertThat(previewRef).isNotEqualTo(adminRef);
        var admin=schemas.path(adminRef.substring(adminRef.lastIndexOf('/')+1)).path("properties");
        for (String field : new String[]{"id","contentType","status","sortOrder","cover","url"}) assertThat(admin.has(field)).as("Admin media %s",field).isTrue();
        var preview=schemas.path(previewRef.substring(previewRef.lastIndexOf('/')+1)).path("properties");
        for (String field : new String[]{"id","mimeType","sortOrder","isCover","url"}) assertThat(preview.has(field)).as("Preview media %s",field).isTrue();
    }

    @Test
    void exportsOpenApiDocument() throws Exception {
        String json = mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();

        JsonNode document = objectMapper.readTree(json);
        JsonNode paths = document.path("paths");
        assertThat(paths.fieldNames()).toIterable().contains(
                "/api/v1/me/merchants",
                "/api/v1/merchants/{merchantId}/locations",
                "/api/v1/media/uploads",
                "/api/v1/media/{mediaId}/complete",
                "/api/v1/merchants/{merchantId}/catalog-items",
                "/api/v1/catalog/items",
                "/api/v1/catalog/items/{itemId}");
        assertThat(json).contains("/api/v1/health");
        for (String command : new String[] {"ratings", "reputation"}) {
            JsonNode parameters=paths.path("/api/v1/admin/maintenance/"+command+"/rebuild").path("post").path("parameters");
            int requiredHeaders=0;
            for (JsonNode parameter : parameters) {
                if (parameter.path("name").asText().equals("Idempotency-Key")
                        || parameter.path("name").asText().equals("X-Admin-Reason")) {
                    assertThat(parameter.path("required").asBoolean()).as("Maintenance %s header %s",command,parameter.path("name").asText()).isTrue();
                    requiredHeaders++;
                }
            }
            assertThat(requiredHeaders).isEqualTo(2);
        }
        assertThat(paths.path("/api/v1/auth/google/status").path("get").isMissingNode()).isFalse();
        String googleStatus = mockMvc.perform(get("/api/v1/auth/google/status"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(objectMapper.readTree(googleStatus).size()).isEqualTo(1);
        assertThat(objectMapper.readTree(googleStatus).path("configured").isBoolean()).isTrue();

        assertHeaderParameter(paths, "/api/v1/merchants/{merchantId}/catalog-items", "post", "Idempotency-Key");
        assertHeaderParameter(paths, "/api/v1/orders/{orderId}/confirm", "post", "Idempotency-Key");
        assertHeaderParameter(paths, "/api/v1/orders/{orderId}/mark-delivered", "post", "Idempotency-Key");
        assertHeaderParameter(paths, "/api/v1/orders/{orderId}/report-delivery-issue", "post", "Idempotency-Key");
        assertHeaderParameter(paths, "/api/v1/media/{mediaId}/complete", "post", "Idempotency-Key");
        assertHeaderParameter(paths, "/api/v1/merchants/{merchantId}/locations/{locationId}", "patch", "If-Match");
        assertHeaderParameter(paths, "/api/v1/merchants/{merchantId}/catalog-items/{itemId}", "patch", "If-Match");
        assertHeaderResponse(paths, "/api/v1/merchants/{merchantId}", "get", "ETag");
        assertHeaderResponse(paths, "/api/v1/merchants/{merchantId}/locations/{locationId}", "get", "ETag");
        JsonNode preparationTime = document.path("components").path("schemas")
                .path("UpdateLocationOfferRequest").path("properties").path("preparationTimeMinutes");
        assertThat(preparationTime.isMissingNode()).isFalse();
        assertThat(preparationTime.path("nullable").asBoolean()
                || preparationTime.path("type").toString().contains("null")
                || preparationTime.path("anyOf").toString().contains("\"type\":\"null\""))
                .as("preparationTimeMinutes schema: %s", preparationTime).isTrue();
        assertEligibleNeedItemsContract(document);
        JsonNode needAllowedActions = document.path("components").path("schemas")
                .path("NeedDetailResponse").path("properties").path("allowedActions");
        assertThat(needAllowedActions.path("type").asText()).isEqualTo("array");
        assertThat(needAllowedActions.path("items").path("enum").toString()).contains("\"CANCEL\"");
        JsonNode manualReconciliation = paths.path("/api/v1/admin/billing/invoices/{invoiceId}/reconciliation").path("post");
        assertThat(manualReconciliation.isMissingNode()).isFalse();
        JsonNode keyHeader = java.util.stream.StreamSupport.stream(manualReconciliation.path("parameters").spliterator(), false)
            .filter(parameter -> parameter.path("name").asText().equals("Idempotency-Key")).findFirst().orElseThrow();
        assertThat(keyHeader.path("required").asBoolean()).isTrue();
        JsonNode reconciliationRequest = document.path("components").path("schemas").path("AdminBillingReconciliationRequest");
        assertThat(reconciliationRequest.path("required").toString()).contains("\"reason\"");
        assertThat(reconciliationRequest.path("properties").path("reason").path("maxLength").asInt()).isEqualTo(400);
        assertThat(document.path("components").path("schemas").path("Invoice").path("properties")
            .path("allowedActions").path("type").asText()).isEqualTo("array");
        String output = System.getProperty("covie.openapi.output", "target/openapi/openapi.json");
        JsonNode legacyPreview = document.path("components").path("schemas").path("Preview").path("properties");
        assertThat(legacyPreview.path("shadow").path("$ref").asText()).isEqualTo("#/components/schemas/LegacyBillingShadowPreview");
        JsonNode shadow = document.path("components").path("schemas").path("LegacyBillingShadowPreview").path("properties");
        assertThat(shadow.fieldNames()).toIterable().containsExactlyInAnyOrder("decisionScope", "observedAt",
            "enforcementEnabled", "evaluatedMerchants", "currentlyAllowed", "wouldAllow", "wouldDeny");
        JsonNode adminAnalyticsOp = paths.path("/api/v1/admin/analytics/overview").path("get");
        assertThat(adminAnalyticsOp.isMissingNode()).as("admin analytics overview GET").isFalse();
        assertQueryParameter(adminAnalyticsOp, "days", false, "integer");
        JsonNode adminAnalyticsProps = document.path("components").path("schemas")
                .path("AdminAnalyticsOverviewResponse").path("properties");
        assertThat(adminAnalyticsProps.fieldNames()).toIterable().contains(
                "rangeDays", "timezone", "gmvVnd", "platformBillingRevenueVnd", "profitVnd",
                "trafficVisits", "ordersCount", "dailySeries", "orderStatusBreakdown");
        Path outputPath = Path.of(output).toAbsolutePath().normalize();
        Files.createDirectories(outputPath.getParent());
        Files.writeString(outputPath, objectMapper.writeValueAsString(canonicalize(document)));
    }

    // Reflection can enumerate Spring Page fields differently across JVMs.
    // Sort object keys only: array ordering and all schema values are preserved.
    private JsonNode canonicalize(JsonNode node) {
        if (node.isObject()) {
            var result = objectMapper.createObjectNode();
            var names = new java.util.ArrayList<String>();
            node.fieldNames().forEachRemaining(names::add);
            names.sort(String::compareTo);
            names.forEach(name -> result.set(name, canonicalize(node.get(name))));
            return result;
        }
        if (node.isArray()) {
            var result = objectMapper.createArrayNode();
            node.forEach(value -> result.add(canonicalize(value)));
            return result;
        }
        return node;
    }

    @Test
    void canonicalExportSortsNestedKeysAndPreservesArrayOrder() throws Exception {
        var input = objectMapper.readTree("{\"z\":[{\"z\":1,\"a\":2},3,1],\"a\":true}");
        assertThat(objectMapper.writeValueAsString(canonicalize(input)))
                .isEqualTo("{\"a\":true,\"z\":[{\"a\":2,\"z\":1},3,1]}");
    }

    private static void assertRequiredHeader(JsonNode operation,String name) {
        assertThat(operation.path("parameters")).anySatisfy(header->{
            assertThat(header.path("name").asText()).isEqualTo(name);
            assertThat(header.path("in").asText()).isEqualTo("header");
            assertThat(header.path("required").asBoolean()).isTrue();
        });
    }

    private void assertHeaderParameter(JsonNode paths, String path, String method, String headerName) {
        assertThat(paths.path(path).path(method).path("parameters").findValuesAsText("name"))
                .contains(headerName);
    }

    private void assertHeaderResponse(JsonNode paths, String path, String method, String headerName) {
        assertThat(paths.path(path).path(method).path("responses").path("200").path("headers").fieldNames())
                .toIterable()
                .contains(headerName);
    }

    private void assertEligibleNeedItemsContract(JsonNode document) {
        JsonNode operation = document.path("paths")
                .path("/api/v1/merchants/{merchantId}/need-requests/{needRequestId}/eligible-items")
                .path("get");
        assertThat(operation.isMissingNode()).as("merchant Need eligible-items GET").isFalse();
        assertThat(operation.path("operationId").asText()).isEqualTo("eligibleItems");
        assertQueryParameter(operation, "locationId", true, "string");
        assertQueryParameter(operation, "limit", false, "integer");
        assertQueryParameter(operation, "cursor", false, "string");
        assertThat(operation.path("responses").path("200").path("content").path("*/*")
                .path("schema").path("$ref").asText())
                .isEqualTo("#/components/schemas/NeedEligibleItemCursorPage");

        JsonNode schemas = document.path("components").path("schemas");
        JsonNode page = schemas.path("NeedEligibleItemCursorPage").path("properties");
        assertThat(page.fieldNames()).toIterable()
                .containsExactlyInAnyOrder("items", "hasMore", "nextCursor", "maxResponseItems");
        assertThat(page.path("items").path("type").asText()).isEqualTo("array");
        assertThat(page.path("items").path("items").path("$ref").asText())
                .isEqualTo("#/components/schemas/NeedEligibleItemResponse");
        assertThat(page.path("hasMore").path("type").asText()).isEqualTo("boolean");
        assertThat(page.path("maxResponseItems").path("type").asText()).isEqualTo("integer");
        JsonNode nextCursor = page.path("nextCursor");
        assertThat(nextCursor.path("nullable").asBoolean()
                || nextCursor.path("type").toString().contains("null")
                || nextCursor.path("anyOf").toString().contains("\"type\":\"null\""))
                .as("nextCursor must allow null on a terminal page: %s", nextCursor).isTrue();

        JsonNode item = schemas.path("NeedEligibleItemResponse").path("properties");
        assertThat(item.fieldNames()).toIterable().containsExactlyInAnyOrder(
                "locationVariantId", "catalogItemId", "variantId", "catalogItemName",
                "variantName", "currentPrice", "available");
        for (String id : new String[] {"locationVariantId", "catalogItemId", "variantId"}) {
            assertThat(item.path(id).path("format").asText()).isEqualTo("uuid");
        }
        assertThat(item.path("currentPrice").path("$ref").asText())
                .isEqualTo("#/components/schemas/MoneyResponse");
        assertThat(item.path("available").path("type").asText()).isEqualTo("boolean");
        JsonNode money = schemas.path("MoneyResponse").path("properties");
        assertThat(money.fieldNames()).toIterable().containsExactlyInAnyOrder("amount", "currency");
        assertThat(money.path("amount").path("type").asText()).isEqualTo("integer");
        assertThat(money.path("currency").path("type").asText()).isEqualTo("string");
    }

    private void assertQueryParameter(JsonNode operation, String name, boolean required, String type) {
        for (JsonNode parameter : operation.path("parameters")) {
            if (name.equals(parameter.path("name").asText())
                    && "query".equals(parameter.path("in").asText())) {
                assertThat(parameter.path("required").asBoolean()).as(name + " required").isEqualTo(required);
                assertThat(parameter.path("schema").path("type").asText()).as(name + " type").isEqualTo(type);
                return;
            }
        }
        assertThat(operation.path("parameters").findValuesAsText("name"))
                .as("missing query parameter " + name).contains(name);
    }
}
