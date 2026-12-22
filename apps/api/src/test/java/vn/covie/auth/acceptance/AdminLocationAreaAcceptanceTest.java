package vn.covie.auth.acceptance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import vn.covie.auth.application.IssuedSession;
import vn.covie.location.model.LocationAreaEntity;
import vn.covie.location.model.LocationAreaStatus;
import vn.covie.location.model.LocationAreaType;
import vn.covie.location.persistence.LocationAreaRepository;
import vn.covie.shared.security.SystemRole;
import vn.covie.users.model.SystemRoleAssignmentEntity;
import vn.covie.users.model.UserEntity;

@AutoConfigureMockMvc
class AdminLocationAreaAcceptanceTest extends AuthAcceptanceSupport {
    @Autowired MockMvc mvc;
    @Autowired LocationAreaRepository repository;

    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Test
    void accessControlRequiresAdminRole() throws Exception {
        mvc.perform(get("/api/v1/admin/location-areas"))
                .andExpect(status().isUnauthorized());

        var user = activeUser("Ordinary user");
        var session = issuer.issue(user.getId(), device());
        mvc.perform(get("/api/v1/admin/location-areas").header("Authorization", bearer(session)))
                .andExpect(status().isForbidden());
    }

    @Test
    void adminCanCreateUpdateAndToggleLocationAreaStatusWithAuditTrail() throws Exception {
        var admin = adminSession("Zone Admin");

        // 1. Create Root Community
        String createJson = """
                {
                    "parentId": null,
                    "areaType": "COMMUNITY",
                    "name": "Khu Đô Thị Vinhomes Grand Park",
                    "slug": "vinhomes-grand-park",
                    "sortOrder": 1
                }
                """;

        var createResult = mvc.perform(post("/api/v1/admin/location-areas")
                        .header("Authorization", bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createJson))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNotEmpty())
                .andExpect(jsonPath("$.name").value("Khu Đô Thị Vinhomes Grand Park"))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andReturn();

        String areaId = MAPPER.readTree(createResult.getResponse().getContentAsString()).path("id").asText();
        UUID rootId = UUID.fromString(areaId);

        // Verify audit log for create
        assertThat(jdbc.queryForObject("select count(*) from audit_logs where entity_id = ? and action = ?",
                Long.class, rootId, "ADMIN_LOCATION_AREA_CREATE")).isEqualTo(1);

        // 2. Update Location Area
        String updateJson = """
                {
                    "parentId": null,
                    "areaType": "COMMUNITY",
                    "name": "Khu Đô Thị Vinhomes Grand Park Thủ Đức",
                    "slug": "vinhomes-grand-park-thu-duc",
                    "sortOrder": 5
                }
                """;

        mvc.perform(put("/api/v1/admin/location-areas/" + rootId)
                        .header("Authorization", bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateJson))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Khu Đô Thị Vinhomes Grand Park Thủ Đức"))
                .andExpect(jsonPath("$.sortOrder").value(5));

        assertThat(jdbc.queryForObject("select count(*) from audit_logs where entity_id = ? and action = ?",
                Long.class, rootId, "ADMIN_LOCATION_AREA_UPDATE")).isEqualTo(1);

        // 3. Prevent Circular Parent Reference
        String circularJson = """
                {
                    "parentId": "%s",
                    "areaType": "COMMUNITY",
                    "name": "Vòng lặp",
                    "slug": "vong-lap",
                    "sortOrder": 1
                }
                """.formatted(rootId);

        mvc.perform(put("/api/v1/admin/location-areas/" + rootId)
                        .header("Authorization", bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(circularJson))
                .andExpect(status().isUnprocessableEntity());

        // 4. Toggle Status to INACTIVE
        String statusJson = "{\"status\": \"INACTIVE\"}";
        mvc.perform(patch("/api/v1/admin/location-areas/" + rootId + "/status")
                        .header("Authorization", bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(statusJson))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("INACTIVE"));

        assertThat(jdbc.queryForObject("select count(*) from audit_logs where entity_id = ? and action = ?",
                Long.class, rootId, "ADMIN_LOCATION_AREA_STATUS_CHANGE")).isEqualTo(1);

        // 5. List all includes INACTIVE for Admin
        mvc.perform(get("/api/v1/admin/location-areas")
                        .header("Authorization", bearer(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == '" + rootId + "')].status")
                        .value(org.hamcrest.Matchers.contains("INACTIVE")));
    }

    private IssuedSession adminSession(String name) {
        UserEntity admin = activeUser(name);
        roles.saveAndFlush(SystemRoleAssignmentEntity.assign(UUID.randomUUID(), admin.getId(), SystemRole.ADMIN, Instant.now()));
        return issuer.issue(admin.getId(), device());
    }

    private String bearer(IssuedSession session) {
        return "Bearer " + session.accessToken().value();
    }
}
