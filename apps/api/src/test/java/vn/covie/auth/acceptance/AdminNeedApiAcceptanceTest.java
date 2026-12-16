package vn.covie.auth.acceptance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.PrecisionModel;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import vn.covie.auth.application.IssuedSession;
import vn.covie.catalog.model.CategoryCatalogType;
import vn.covie.catalog.model.CategoryEntity;
import vn.covie.catalog.model.CategoryStatus;
import vn.covie.catalog.persistence.CategoryRepository;
import vn.covie.location.model.LocationAreaEntity;
import vn.covie.location.persistence.LocationAreaRepository;
import vn.covie.merchants.model.MerchantLocationEntity;
import vn.covie.merchants.model.MerchantProfileEntity;
import vn.covie.merchants.persistence.MerchantLocationRepository;
import vn.covie.merchants.persistence.MerchantProfileRepository;
import vn.covie.needs.model.NeedRequestEntity;
import vn.covie.needs.model.NeedResponseEntity;
import vn.covie.needs.model.NeedType;
import vn.covie.needs.persistence.NeedRequestRepository;
import vn.covie.needs.persistence.NeedResponseRepository;
import vn.covie.shared.security.SystemRole;
import vn.covie.users.model.SystemRoleAssignmentEntity;
import vn.covie.users.model.UserEntity;

@AutoConfigureMockMvc
class AdminNeedApiAcceptanceTest extends AuthAcceptanceSupport {
    @Autowired MockMvc mvc;
    @Autowired NeedRequestRepository needRequests;
    @Autowired NeedResponseRepository needResponses;
    @Autowired CategoryRepository categories;
    @Autowired MerchantProfileRepository merchants;
    @Autowired MerchantLocationRepository locations;

    private static final GeometryFactory GEOMETRY_FACTORY = new GeometryFactory(new PrecisionModel(), 4326);
    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Test
    void accessControlRequiresAdminRole() throws Exception {
        mvc.perform(get("/api/v1/admin/need-requests"))
                .andExpect(status().isUnauthorized());

        var buyer = activeUser("Ordinary buyer");
        var ordinarySession = issuer.issue(buyer.getId(), device());
        mvc.perform(get("/api/v1/admin/need-requests").header("Authorization", bearer(ordinarySession)))
                .andExpect(status().isForbidden());
    }

    @Test
    void adminCanSearchAndPageNeedsAndFetchDetailWithResponses() throws Exception {
        var admin = adminSession("Need Admin");
        var buyer = activeUser("Resident Buyer");
        Instant now = Instant.now();

        UUID catId = UUID.randomUUID();
        categories.saveAndFlush(CategoryEntity.create(catId, null, "Thực phẩm", "thuc-pham", CategoryCatalogType.PRODUCT, CategoryStatus.ACTIVE, 10));

        UUID need1 = UUID.randomUUID();
        var point = GEOMETRY_FACTORY.createPoint(new Coordinate(106.7, 10.8));
        point.setSRID(4326);
        var snapshot = MAPPER.createObjectNode().put("addressText", "Căn hộ 12.04 Tòa S1.02").put("note", "Giao ban ngày");

        var entity1 = NeedRequestEntity.create(
                need1, buyer.getId(), NeedType.PRODUCT, catId,
                "Cần mua 5kg gạo ST25", "gao st25 thom ngon", "Cần gấp trong chiều nay",
                5L, null, point, snapshot, 1000, now.plusSeconds(3600), now);
        needRequests.saveAndFlush(entity1);

        UUID need2 = UUID.randomUUID();
        var entity2 = NeedRequestEntity.create(
                need2, buyer.getId(), NeedType.PRODUCT, catId,
                "Cần tìm thợ sửa điều hòa", "sua dieu hoa daikin", "Máy lạnh không mát",
                1L, null, point, snapshot, 2000, now.plusSeconds(7200), now);
        needRequests.saveAndFlush(entity2);

        // Add merchant response to need1
        UUID merchantId = UUID.randomUUID();
        merchants.saveAndFlush(MerchantProfileEntity.create(merchantId, "Gạo Sạch Nội Khu", "gao-sach", now));
        UUID locationId = UUID.randomUUID();
        locations.saveAndFlush(MerchantLocationEntity.create(locationId, merchantId, "Kho S1", "S1.01", 10.8, 106.7, now));

        UUID respId = UUID.randomUUID();
        needResponses.saveAndFlush(NeedResponseEntity.active(respId, need1, merchantId, locationId, buyer.getId(), "Shop có sẵn gạo giao ngay nhé!", now));

        // Test search list
        mvc.perform(get("/api/v1/admin/need-requests")
                        .header("Authorization", bearer(admin))
                        .param("page", "0")
                        .param("size", "10")
                        .param("q", "gạo"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].id").value(need1.toString()))
                .andExpect(jsonPath("$.items[0].title").value("Cần mua 5kg gạo ST25"))
                .andExpect(jsonPath("$.items[0].buyerDisplayName").value("Resident Buyer"))
                .andExpect(jsonPath("$.items[0].responseCount").value(1))
                // Verify PII is masked: geoPoint and locationSnapshot should NOT exist in response
                .andExpect(jsonPath("$.items[0].geoPoint").doesNotExist())
                .andExpect(jsonPath("$.items[0].locationSnapshot").doesNotExist());

        // Test detail endpoint
        mvc.perform(get("/api/v1/admin/need-requests/" + need1)
                        .header("Authorization", bearer(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(need1.toString()))
                .andExpect(jsonPath("$.title").value("Cần mua 5kg gạo ST25"))
                .andExpect(jsonPath("$.description").value("Cần gấp trong chiều nay"))
                .andExpect(jsonPath("$.categoryName").value("Thực phẩm"))
                .andExpect(jsonPath("$.responses.length()").value(1))
                .andExpect(jsonPath("$.responses[0].merchantName").value("Gạo Sạch Nội Khu"))
                .andExpect(jsonPath("$.responses[0].note").value("Shop có sẵn gạo giao ngay nhé!"))
                .andExpect(jsonPath("$.locationSnapshot").doesNotExist());

        // Nonexistent detail returns 404
        mvc.perform(get("/api/v1/admin/need-requests/" + UUID.randomUUID())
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
