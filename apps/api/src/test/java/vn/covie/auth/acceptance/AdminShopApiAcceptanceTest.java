package vn.covie.auth.acceptance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import vn.covie.auth.application.IssuedSession;
import vn.covie.merchants.model.MerchantLocationEntity;
import vn.covie.merchants.model.MerchantProfileEntity;
import vn.covie.merchants.persistence.MerchantLocationRepository;
import vn.covie.merchants.persistence.MerchantProfileRepository;
import vn.covie.shared.security.SystemRole;
import vn.covie.users.model.SystemRoleAssignmentEntity;
import vn.covie.users.model.UserEntity;

@AutoConfigureMockMvc
class AdminShopApiAcceptanceTest extends AuthAcceptanceSupport {
    @Autowired MockMvc mvc;
    @Autowired MerchantProfileRepository merchants;
    @Autowired MerchantLocationRepository locations;

    @Test
    void accessControlRequiresAdminRole() throws Exception {
        mvc.perform(get("/api/v1/admin/shops"))
                .andExpect(status().isUnauthorized());

        var user = activeUser("Ordinary user");
        var session = issuer.issue(user.getId(), device());
        mvc.perform(get("/api/v1/admin/shops").header("Authorization", bearer(session)))
                .andExpect(status().isForbidden());
    }

    @Test
    void adminCanSearchShopsAndGetDetail() throws Exception {
        var admin = adminSession("Shop Admin");
        Instant now = Instant.now();

        UUID merchantId = UUID.randomUUID();
        merchants.saveAndFlush(MerchantProfileEntity.create(merchantId, "Tiệm Bánh Mì Cô Ba", "tiem-banh-mi-co-ba", now));

        UUID loc1 = UUID.randomUUID();
        var shop1 = MerchantLocationEntity.create(loc1, merchantId, "Chi nhánh S2.01", "S2.01 Vinhomes Grand Park", 10.84, 106.83, now);
        locations.saveAndFlush(shop1);

        UUID loc2 = UUID.randomUUID();
        var shop2 = MerchantLocationEntity.create(loc2, merchantId, "Chi nhánh Origami S7", "S7.02 Phân khu Origami", 10.85, 106.84, now);
        locations.saveAndFlush(shop2);

        // List all shops
        mvc.perform(get("/api/v1/admin/shops")
                        .header("Authorization", bearer(admin))
                        .param("page", "0")
                        .param("size", "10")
                        .param("q", "Origami"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].id").value(loc2.toString()))
                .andExpect(jsonPath("$.items[0].name").value("Chi nhánh Origami S7"))
                .andExpect(jsonPath("$.items[0].merchantName").value("Tiệm Bánh Mì Cô Ba"));

        // Detail endpoint
        mvc.perform(get("/api/v1/admin/shops/" + loc1)
                        .header("Authorization", bearer(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(loc1.toString()))
                .andExpect(jsonPath("$.name").value("Chi nhánh S2.01"))
                .andExpect(jsonPath("$.merchantName").value("Tiệm Bánh Mì Cô Ba"))
                .andExpect(jsonPath("$.addressText").value("S2.01 Vinhomes Grand Park"));

        // Nonexistent shop returns 404
        mvc.perform(get("/api/v1/admin/shops/" + UUID.randomUUID())
                        .header("Authorization", bearer(admin)))
                .andExpect(status().isNotFound());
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
