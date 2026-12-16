package vn.covie.admin.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.auth.application.InitialSessionIssuer;
import vn.covie.auth.model.DeviceMetadata;
import vn.covie.shared.security.SystemRole;
import vn.covie.support.PostgresIntegrationTest;
import vn.covie.users.model.SystemRoleAssignmentEntity;
import vn.covie.users.model.UserEntity;
import vn.covie.users.persistence.SystemRoleAssignmentRepository;
import vn.covie.users.persistence.UserRepository;

@AutoConfigureMockMvc
@SpringBootTest
@Transactional
class AdminAnalyticsHttpIntegrationTest extends PostgresIntegrationTest {
    @Autowired MockMvc http;
    @Autowired ObjectMapper json;
    @Autowired UserRepository users;
    @Autowired SystemRoleAssignmentRepository roles;
    @Autowired InitialSessionIssuer issuer;

    private String adminToken() {
        UUID userId = UUID.randomUUID();
        users.saveAndFlush(UserEntity.active(userId, "Analytics Admin", Instant.now()));
        roles.saveAndFlush(
                SystemRoleAssignmentEntity.assign(UUID.randomUUID(), userId, SystemRole.ADMIN, Instant.now())
        );
        return "Bearer " + issuer.issue(userId, new DeviceMetadata("Test", "Admin analytics")).accessToken().value();
    }

    private String userToken() {
        UUID userId = UUID.randomUUID();
        users.saveAndFlush(UserEntity.active(userId, "Normal Buyer", Instant.now()));
        return "Bearer " + issuer.issue(userId, new DeviceMetadata("Test", "Normal buyer")).accessToken().value();
    }

    @Test
    void enforcesAuthenticationAndAdminRoleOnAnalyticsOverview() throws Exception {
        http.perform(get("/api/v1/admin/analytics/overview"))
                .andExpect(status().isUnauthorized());

        http.perform(get("/api/v1/admin/analytics/overview").header("Authorization", userToken()))
                .andExpect(status().isForbidden());
    }

    @Test
    void returnsRealPostgresAggregatesWithTimezoneBucketsAndExplicitNulls() throws Exception {
        String token = adminToken();

        var response = http.perform(
                        get("/api/v1/admin/analytics/overview")
                                .param("days", "30")
                                .header("Authorization", token)
                )
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "private, no-store"))
                .andReturn()
                .getResponse();

        var body = json.readTree(response.getContentAsString());
        assertThat(body.path("metricVersion").asText()).isEqualTo("v1");
        assertThat(body.path("timezone").asText()).isEqualTo("Asia/Ho_Chi_Minh");
        assertThat(body.path("rangeDays").asInt()).isEqualTo(30);
        assertThat(body.path("dataCompleteness").asText()).isEqualTo("COMPLETE");
        assertThat(body.path("profitVnd").isNull()).isTrue();
        assertThat(body.path("trafficVisits").isNull()).isTrue();
        assertThat(body.path("dailySeries").isArray()).isTrue();
        assertThat(body.path("dailySeries").size()).isEqualTo(30);
        assertThat(body.path("totalUsers").asLong()).isGreaterThanOrEqualTo(1L);

        http.perform(
                        get("/api/v1/admin/analytics/overview")
                                .param("days", "15")
                                .header("Authorization", token)
                )
                .andExpect(status().isUnprocessableEntity());
    }
}
