package vn.covie.needs.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import java.util.Map;
import java.util.UUID;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import vn.covie.auth.application.InitialSessionIssuer;
import vn.covie.auth.model.DeviceMetadata;
import vn.covie.support.PostgresIntegrationTest;

@AutoConfigureMockMvc
class NeedComposerFallbackIntegrationTest extends PostgresIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired InitialSessionIssuer tokens;
    private final ObjectMapper json=new ObjectMapper();

    @Test void defaultOffKeepsLegacyWritesRejectsEnrichedAndRetainsPrivateReadOfExistingPosts() throws Exception {
        var buyer=UUID.randomUUID();
        db.update("insert into users(id,display_name,account_status,created_at,updated_at) values (?,'Test buyer','ACTIVE',now(),now())",buyer);
        String auth="Bearer "+tokens.issue(buyer,new DeviceMetadata("Need test","Local fallback")).accessToken().value();
        String base="/api/v1/me/need-requests";
        mvc.perform(get(base+"/composer-capabilities").header("Authorization",auth))
                .andExpect(status().isOk()).andExpect(jsonPath("$.enhancedWritesEnabled").value(false));
        UUID cat=db.queryForObject("select id from categories where catalog_type in ('PRODUCT','BOTH') and status='ACTIVE' limit 1",UUID.class);
        var data=json.valueToTree(Map.of("categoryId",cat.toString(),"type","PRODUCT","title","Buyer need","queryText","Laptop",
                "lat",10.8,"lng",106.7,"radiusMeters",5000,"expiresAt",java.time.Instant.now().plusSeconds(86400).toString()));
        var draft=(com.fasterxml.jackson.databind.node.ObjectNode)data;
        var legacy=mvc.perform(post(base).header("Authorization",auth).header("Idempotency-Key",UUID.randomUUID().toString())
                .contentType(MediaType.APPLICATION_JSON).content(draft.toString())).andExpect(status().isCreated()).andReturn();
        UUID need=UUID.fromString(json.readTree(legacy.getResponse().getContentAsByteArray()).get("id").asText());
        var key=UUID.randomUUID().toString();
        draft.put("budgetMaxVnd",0);
        mvc.perform(post(base).header("Authorization",auth).header("Idempotency-Key",key)
                .contentType(MediaType.APPLICATION_JSON).content(draft.toString())).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.error.code").value("NEED_ENHANCED_WRITES_DISABLED"));
        assertThat(db.queryForObject("select count(*) from need_requests where buyer_user_id=?",Long.class,buyer)).isEqualTo(1L);
        // Represent a real post written by the V051 writer prior to the flag being disabled.
        var jpg=new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(new java.awt.image.BufferedImage(4,4,java.awt.image.BufferedImage.TYPE_INT_RGB),"jpeg",jpg);
        db.update("update need_requests set listing_kind='RESALE',budget_max_vnd=150000 where id=?",need);
        db.update("insert into need_reference_images(need_id,ordinal,jpeg) values (?,0,?)",need,jpg.toByteArray());
        mvc.perform(get(base).header("Authorization",auth)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].budgetMaxVnd").value(150000)).andExpect(jsonPath("$.items[0].imageCount").value(1));
        mvc.perform(get(base+"/"+need).header("Authorization",auth)).andExpect(status().isOk())
                .andExpect(jsonPath("$.listingKind").value("RESALE"));
        mvc.perform(get(base+"/"+need+"/images/0").header("Authorization",auth)).andExpect(status().isOk());
        mvc.perform(get(base+"/"+need+"/images/0")).andExpect(status().isUnauthorized());
    }
}
