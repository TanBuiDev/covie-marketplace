package vn.covie.catalog.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.auth.application.InitialSessionIssuer;
import vn.covie.auth.model.DeviceMetadata;
import vn.covie.catalog.application.CategoryAdminCommandService.*;
import vn.covie.catalog.model.*;
import vn.covie.shared.security.SystemRole;
import vn.covie.support.PostgresIntegrationTest;
import vn.covie.users.model.SystemRoleAssignmentEntity;
import vn.covie.users.model.UserEntity;
import vn.covie.users.persistence.SystemRoleAssignmentRepository;
import vn.covie.users.persistence.UserRepository;

@AutoConfigureMockMvc
@SpringBootTest
@Transactional
class AdminCategoryHttpIntegrationTest extends PostgresIntegrationTest {
    @Autowired MockMvc http;
    @Autowired ObjectMapper json;
    @Autowired UserRepository users;
    @Autowired SystemRoleAssignmentRepository roles;
    @Autowired InitialSessionIssuer issuer;

    private String adminToken() {
        UUID userId = UUID.randomUUID();
        users.saveAndFlush(UserEntity.active(userId, "Admin Tester", Instant.now()));
        roles.saveAndFlush(SystemRoleAssignmentEntity.assign(UUID.randomUUID(), userId, SystemRole.ADMIN, Instant.now()));
        return "Bearer " + issuer.issue(userId, new DeviceMetadata("Test", "Admin category")).accessToken().value();
    }

    private String userToken() {
        UUID userId = UUID.randomUUID();
        users.saveAndFlush(UserEntity.active(userId, "Normal User", Instant.now()));
        return "Bearer " + issuer.issue(userId, new DeviceMetadata("Test", "Normal user")).accessToken().value();
    }

    @Test
    void rejectsNonAdminRequests() throws Exception {
        http.perform(get("/api/v1/admin/categories"))
                .andExpect(status().isUnauthorized());

        http.perform(get("/api/v1/admin/categories")
                .header("Authorization", userToken()))
                .andExpect(status().isForbidden());
    }

    @Test
    void completeAdminCategoryAndAttributeLifecycle() throws Exception {
        String token = adminToken();

        // 1. List categories
        var listRes = http.perform(get("/api/v1/admin/categories").header("Authorization", token))
                .andExpect(status().isOk())
                .andReturn().getResponse();
        var listNode = json.readTree(listRes.getContentAsString());
        assertThat(listNode.isArray()).isTrue();
        // Should contain seeded categories from V041
        assertThat(listRes.getContentAsString()).contains("Ẩm thực & Món ngon");

        // 2. Create parent category
        var createCatReq = new CreateCategoryRequest("Đồ thủ công & Quà tặng", "do-thu-cong", CategoryCatalogType.PRODUCT, null, 10);
        var createCatRes = http.perform(post("/api/v1/admin/categories")
                .header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(createCatReq)))
                .andExpect(status().isCreated())
                .andReturn().getResponse();
        var createdCatNode = json.readTree(createCatRes.getContentAsString());
        UUID parentCatId = UUID.fromString(createdCatNode.path("id").asText());
        assertThat(createdCatNode.path("name").asText()).isEqualTo("Đồ thủ công & Quà tặng");
        assertThat(createdCatNode.path("slug").asText()).isEqualTo("do-thu-cong");

        // 3. Create child category
        var createChildReq = new CreateCategoryRequest("Gốm sứ trang trí", "gom-su-trang-tri", CategoryCatalogType.PRODUCT, parentCatId, 1);
        var createChildRes = http.perform(post("/api/v1/admin/categories")
                .header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(createChildReq)))
                .andExpect(status().isCreated())
                .andReturn().getResponse();
        UUID childCatId = UUID.fromString(json.readTree(createChildRes.getContentAsString()).path("id").asText());

        // 4. Update child category
        var updateCatReq = new UpdateCategoryRequest("Gốm sứ Bát Tràng", "gom-su-bat-trang", CategoryCatalogType.PRODUCT, parentCatId, CategoryStatus.ACTIVE, 2);
        http.perform(put("/api/v1/admin/categories/" + childCatId)
                .header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(updateCatReq)))
                .andExpect(status().isOk());

        // 5. Add Attribute with options to child category
        var createAttrReq = new CreateAttributeRequest("Loại men", "glaze_type", CategoryAttributeType.SINGLE_SELECT, true, true, 1, List.of("Men rạn", "Men lam", "Men hỏa biến"));
        var createAttrRes = http.perform(post("/api/v1/admin/categories/" + childCatId + "/attributes")
                .header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(createAttrReq)))
                .andExpect(status().isCreated())
                .andReturn().getResponse();
        var attrNode = json.readTree(createAttrRes.getContentAsString());
        UUID attrId = UUID.fromString(attrNode.path("id").asText());
        assertThat(attrNode.path("name").asText()).isEqualTo("Loại men");
        assertThat(attrNode.path("options").size()).isEqualTo(3);

        // 6. Duplicate attribute key rejected with 409
        http.perform(post("/api/v1/admin/categories/" + childCatId + "/attributes")
                .header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(createAttrReq)))
                .andExpect(status().isConflict());

        // 7. Add another option to attribute
        var addOptReq = new AddOptionRequest("Men ngọc", 4);
        var addOptRes = http.perform(post("/api/v1/admin/categories/attributes/" + attrId + "/options")
                .header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(addOptReq)))
                .andExpect(status().isCreated())
                .andReturn().getResponse();
        UUID optId = UUID.fromString(json.readTree(addOptRes.getContentAsString()).path("id").asText());

        // 8. Delete option
        http.perform(delete("/api/v1/admin/categories/attributes/options/" + optId)
                .header("Authorization", token))
                .andExpect(status().isNoContent());

        // 9. Get Category detail
        var detailRes = http.perform(get("/api/v1/admin/categories/" + childCatId)
                .header("Authorization", token))
                .andExpect(status().isOk())
                .andReturn().getResponse();
        var detailNode = json.readTree(detailRes.getContentAsString());
        assertThat(detailNode.path("name").asText()).isEqualTo("Gốm sứ Bát Tràng");
        assertThat(detailNode.path("attributes").size()).isEqualTo(1);

        // 10. Delete parent category rejected while child exists
        http.perform(delete("/api/v1/admin/categories/" + parentCatId)
                .header("Authorization", token))
                .andExpect(status().isConflict());

        // 11. Delete attribute
        http.perform(delete("/api/v1/admin/categories/attributes/" + attrId)
                .header("Authorization", token))
                .andExpect(status().isNoContent());

        // 12. Delete child category then parent category
        http.perform(delete("/api/v1/admin/categories/" + childCatId)
                .header("Authorization", token))
                .andExpect(status().isNoContent());

        http.perform(delete("/api/v1/admin/categories/" + parentCatId)
                .header("Authorization", token))
                .andExpect(status().isNoContent());
    }
}
