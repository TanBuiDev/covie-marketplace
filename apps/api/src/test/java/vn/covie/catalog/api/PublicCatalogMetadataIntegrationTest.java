package vn.covie.catalog.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.utility.DockerImageName;
import vn.covie.support.PostgresIntegrationTest;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@AutoConfigureMockMvc
@TestPropertySource(properties={"covie.rate-limit.enabled=true","covie.rate-limit.hmac-key=isolated-metadata-test-key",
    "covie.rate-limit.policies.PUBLIC_DISCOVERY.capacity=12",
    "covie.rate-limit.policies.PUBLIC_DISCOVERY.refill-tokens=12",
    "covie.rate-limit.policies.PUBLIC_DISCOVERY.refill-period=1h",
    "covie.rate-limit.policies.PUBLIC_DISCOVERY.fail-closed=true",
    "covie.rate-limit.policies.PUBLIC_CATALOG_MEDIA_READ.capacity=24",
    "covie.rate-limit.policies.PUBLIC_CATALOG_MEDIA_READ.refill-tokens=24",
    "covie.rate-limit.policies.PUBLIC_CATALOG_MEDIA_READ.refill-period=1h",
    "covie.rate-limit.policies.PUBLIC_CATALOG_MEDIA_READ.fail-closed=true"})
class PublicCatalogMetadataIntegrationTest extends PostgresIntegrationTest {
    static final GenericContainer<?> REDIS=new GenericContainer<>(DockerImageName.parse("redis:8-alpine")).withExposedPorts(6379);
    static {REDIS.start();}
    @DynamicPropertySource static void redis(DynamicPropertyRegistry r){
        r.add("spring.data.redis.url",()->"redis://"+REDIS.getHost()+":"+REDIS.getMappedPort(6379));
    }
    @Autowired MockMvc http;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @Autowired vn.covie.auth.application.InitialSessionIssuer issuer;
    @Autowired vn.covie.auth.application.SessionManagementService sessionManagement;
    @Autowired vn.covie.auth.security.AuthProperties authProperties;
    @Autowired org.springframework.security.oauth2.jwt.JwtEncoder jwtEncoder;
    @Autowired vn.covie.users.persistence.UserRepository users;
    @org.springframework.test.context.bean.override.mockito.MockitoBean vn.covie.media.storage.ObjectStorage objectStore;

    @Test
    void treesMatchPreviousRootAndChildReadsAndOmitInactiveParents() throws Exception {
        UUID root=category(null,"ACTIVE"),child=category(root,"ACTIVE"),inactive=category(null,"INACTIVE"),hiddenChild=category(inactive,"ACTIVE");
        var oldRoots=body(get("/api/v1/categories"),"192.0.2.10");
        var oldChildren=body(get("/api/v1/categories").param("parentId",root.toString()),"192.0.2.10");
        var tree=body(get("/api/v1/categories/tree"),"192.0.2.10");
        assertThat(ids(tree)).containsExactlyElementsOf(ids(oldRoots));
        JsonNode node=find(tree,root);
        assertThat(ids(node.path("children"))).containsExactlyElementsOf(ids(oldChildren));
        assertThat(ids(node.path("children"))).contains(child.toString());
        assertThat(ids(tree)).doesNotContain(inactive.toString(),hiddenChild.toString());
        assertThat(tree.toString()).doesNotContain(hiddenChild.toString());

        UUID a=area(null,"ACTIVE"),b=area(a,"ACTIVE"),c=area(null,"INACTIVE"),d=area(c,"ACTIVE");
        var oldAreas=body(get("/api/v1/location-areas"),"192.0.2.11");
        var combined=body(get("/api/v1/location-areas/browse"),"192.0.2.11");
        List<String> expected=new ArrayList<>(ids(oldAreas));
        // Existing public children endpoint is broad; verify each active root's order.
        var direct=body(get("/api/v1/location-areas").param("parentId",a.toString()),"192.0.2.11");
        assertThat(ids(direct)).contains(b.toString());
        assertThat(ids(combined).subList(0,expected.size())).containsExactlyElementsOf(expected);
        assertThat(ids(combined)).contains(a.toString(),b.toString()).doesNotContain(c.toString(),d.toString());
    }

    @Test
    void ratingsAreOneBoundedVisibleSummaryWithoutReviewsAndUnknownIdsOmitted() throws Exception {
        var f=fixture();
        var response=body(get("/api/v1/catalog/items/ratings").param("itemIds",
                String.join(",",f.rated.toString(),f.unrated.toString(),f.hidden.toString(),f.unavailable.toString(),UUID.randomUUID().toString())),"192.0.2.12");
        assertThat(response.size()).isEqualTo(2);
        assertThat(response.path(f.rated.toString()).path("reviewCount").asLong()).isEqualTo(2);
        assertThat(response.path(f.rated.toString()).path("averageRating").asDouble()).isEqualTo(4.5);
        assertThat(response.path(f.unrated.toString()).path("reviewCount").asLong()).isZero();
        assertThat(response.path(f.unrated.toString()).path("averageRating").asDouble()).isZero();
        assertThat(response.has(f.hidden.toString())).isFalse();
        assertThat(response.has(f.unavailable.toString())).isFalse();
        assertThat(response.toString()).doesNotContain("comment","reviewer","avatar");
        http.perform(get("/api/v1/catalog/items/ratings").param("itemIds",f.rated+","+f.rated).with(r->{r.setRemoteAddr("192.0.2.12");return r;}))
                .andExpect(status().isUnprocessableEntity()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        String oversized=java.util.stream.IntStream.range(0,51).mapToObj(i->UUID.randomUUID().toString()).collect(java.util.stream.Collectors.joining(","));
        http.perform(get("/api/v1/catalog/items/ratings").param("itemIds",oversized).with(r->{r.setRemoteAddr("192.0.2.12");return r;}))
                .andExpect(status().isUnprocessableEntity());
        http.perform(get("/api/v1/catalog/items/ratings").param("itemIds","not-a-uuid").with(r->{r.setRemoteAddr("192.0.2.12");return r;}))
                .andExpect(status().is4xxClientError());
    }

    @Test
    void threeSharedLoopbackStorefrontRendersFitBudgetButBurstAndDirectAbuseStillGet429() throws Exception {
        var f=fixture();
        // Each simulated SSR navigation now needs only 4 public reads regardless of cards/areas.
        for(int buyer=0;buyer<3;buyer++){
            body(get("/api/v1/categories/tree"),"127.0.0.1");
            body(get("/api/v1/location-areas/browse"),"127.0.0.1");
            body(get("/api/v1/catalog/items").param("lat","10.8").param("lng","106.7")
                    .param("radiusMeters","50000").param("page","1").param("limit","24"),"127.0.0.1");
            body(get("/api/v1/catalog/items/ratings").param("itemIds",f.rated+","+f.unrated),"127.0.0.1");
        }
        http.perform(get("/api/v1/catalog/items/ratings").param("itemIds",f.rated.toString())
                .with(r->{r.setRemoteAddr("127.0.0.1");return r;}))
                .andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));

        for(int attempt=0;attempt<12;attempt++)body(get("/api/v1/categories/tree"),"198.51.100.10");
        // No new trusted bypass header or user-controlled SSR identity exists.
        http.perform(get("/api/v1/categories/tree").header("X-Covie-SSR-Client-IP","203.0.113.55")
                .header("X-Covie-Internal","true").with(r->{r.setRemoteAddr("198.51.100.10");return r;}))
                .andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));
        body(get("/api/v1/categories/tree"),"198.51.100.11");
        var raw=new org.springframework.mock.web.MockHttpServletRequest();
        raw.setRemoteAddr("198.51.100.10");raw.addHeader("X-Forwarded-For","203.0.113.55");raw.addHeader("X-Real-IP","203.0.113.55");
        assertThat(new vn.covie.ratelimit.ClientIpResolver().resolve(raw)).isEqualTo("198.51.100.10");
    }

    @Test
    void pageSizedPublicImagesUseIndependentBoundedBudgetAndRetainVisibilityAndNoStore() throws Exception {
        var f=fixture();
        byte[] imageBytes={(byte)0xff,(byte)0xd8,(byte)0xff,(byte)0xd9};
        java.util.List<UUID> imageIds=new ArrayList<>();
        for(int i=0;i<24;i++) {
            UUID img=UUID.randomUUID();imageIds.add(img);
            db.update("""
                insert into media_assets(id,storage_provider,storage_key,upload_purpose,mime_type,size_bytes,media_status,upload_expires_at,verified_at,created_at)
                values (?,'S3',?,'CATALOG_IMAGE','image/jpeg',?,'READY',now()+interval '1 hour',now(),now())
                """,img,"u3-catalog/test-"+img,imageBytes.length);
            db.update("insert into catalog_item_media(catalog_item_id,media_asset_id,media_type,sort_order,is_primary) values (?,?,'IMAGE',?,?)",
                f.rated,img,i,i==0);
        }
        org.mockito.Mockito.when(objectStore.openRange(org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.eq(0L),
            org.mockito.ArgumentMatchers.eq((long)imageBytes.length-1),org.mockito.ArgumentMatchers.eq((long)imageBytes.length)))
            .thenAnswer(call->new java.io.ByteArrayInputStream(imageBytes));
        final String ip="192.0.2.80";
        String publicPath="/api/v1/catalog/items/"+f.rated+"/images/";
        // One page-sized burst must not consume the existing metadata bucket.
        for(UUID id:imageIds) http.perform(get(publicPath+id).with(r->{r.setRemoteAddr(ip);return r;}))
            .andExpect(status().isOk()).andExpect(content().bytes(imageBytes)).andExpect(content().contentType("image/jpeg"))
            .andExpect(header().string("Cache-Control","no-store"));
        http.perform(get(publicPath+imageIds.getFirst()).with(r->{r.setRemoteAddr(ip);return r;}))
            .andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));
        for(int i=0;i<12;i++) body(get("/api/v1/categories/tree"),ip);
        http.perform(get("/api/v1/categories/tree").with(r->{r.setRemoteAddr(ip);return r;}))
            .andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));

        // Distinct IP can serve the same public asset. Hidden listings and
        // unrelated media remain 404 before any bytes are read.
        final String fresh="192.0.2.81";
        http.perform(get(publicPath+imageIds.getFirst()).with(r->{r.setRemoteAddr(fresh);return r;}))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"));
        http.perform(get("/api/v1/catalog/items/"+f.hidden+"/images/"+imageIds.getFirst()).with(r->{r.setRemoteAddr(fresh);return r;}))
            .andExpect(status().isNotFound());
        http.perform(get(publicPath+UUID.randomUUID()).with(r->{r.setRemoteAddr(fresh);return r;}))
            .andExpect(status().isNotFound());
        org.mockito.Mockito.verify(objectStore,org.mockito.Mockito.times(25)).openRange(
            org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.anyLong(),
            org.mockito.ArgumentMatchers.anyLong(),org.mockito.ArgumentMatchers.anyLong());

        // A malformed URI continues to consume metadata quota rather than
        // exploiting the dedicated image classification.
        final String malformed="192.0.2.82";
        for(int i=0;i<12;i++) http.perform(get("/api/v1/catalog/items/not-a-uuid/images/"+imageIds.getFirst())
                .with(r->{r.setRemoteAddr(malformed);return r;})).andExpect(status().isUnprocessableEntity());
        http.perform(get("/api/v1/categories/tree").with(r->{r.setRemoteAddr(malformed);return r;}))
            .andExpect(status().isTooManyRequests());
        http.perform(get("/api/v1/merchants/"+UUID.randomUUID()+"/catalog-items/"+f.rated+"/images/"+imageIds.getFirst()))
            .andExpect(status().isUnauthorized());
        http.perform(get("/api/v1/admin/catalog-items/"+f.rated+"/images/"+imageIds.getFirst()))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void identityIndependentImageAndSlotsIgnoreOnlyIncidentalCookieEvenWhenExpiredOrRevoked() throws Exception {
        var f=fixture();
        byte[] bytes={(byte)0xff,(byte)0xd8,(byte)0xff,(byte)0xd9};
        UUID img=UUID.randomUUID();
        String storageKey="u3-catalog/cookie-fixture-"+img;
        db.update("""
            insert into media_assets(id,storage_provider,storage_key,upload_purpose,mime_type,size_bytes,media_status,upload_expires_at,verified_at,created_at)
            values (?,'S3',?,'CATALOG_IMAGE','image/jpeg',?,'READY',now()+interval '1 hour',now(),now())
            """,img,storageKey,bytes.length);
        db.update("insert into catalog_item_media(catalog_item_id,media_asset_id,media_type,sort_order,is_primary) values (?,?,'IMAGE',0,true),(?,?,'IMAGE',0,true)",
            f.rated,img,f.hidden,img);
        org.mockito.Mockito.when(objectStore.openRange(storageKey,0,bytes.length-1,bytes.length))
            .thenAnswer(call->new java.io.ByteArrayInputStream(bytes));

        UUID location=db.queryForObject("""
            select lv.merchant_location_id from location_variants lv join variants v on v.id=lv.variant_id
            where v.catalog_item_id=? limit 1
            """,UUID.class,f.rated);
        db.update("update merchant_locations set service_enabled=true where id=?",location);
        var tomorrow=java.time.LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).plusDays(1);
        db.update("""
            insert into merchant_location_hours(id,merchant_location_id,day_of_week,operation_type,open_time,close_time)
            values (?,?,?,'SHOP','08:00'::time,'12:00'::time)
            """,UUID.randomUUID(),location,tomorrow.getDayOfWeek().getValue());
        String imagePath="/api/v1/catalog/items/"+f.rated+"/images/"+img;
        String slotPath="/api/v1/catalog/locations/"+location+"/slots?date="+tomorrow;
        var user=users.saveAndFlush(vn.covie.users.model.UserEntity.active(UUID.randomUUID(),"Cookie test buyer",java.time.Instant.now()));
        db.update("insert into system_role_assignments(id,user_id,role,created_at) values (?,?,'USER',now())",UUID.randomUUID(),user.getId());
        var device=new vn.covie.auth.model.DeviceMetadata("Cookie regression test","local-test");
        var active=issuer.issue(user.getId(),device);
        var revoked=issuer.issue(user.getId(),device);
        sessionManagement.revokeSession(user.getId(),revoked.sessionId(),vn.covie.auth.model.AuthSessionRevocationReason.USER_REVOKED);
        var expiredService=new vn.covie.auth.security.JwtTokenService(jwtEncoder,authProperties,
            ()->java.time.Instant.now().minus(authProperties.accessTokenTtl()).minusSeconds(300),new vn.covie.shared.id.UuidV7Generator());
        String expired=expiredService.issueAccessToken(user.getId(),active.sessionId(),java.util.Set.of(vn.covie.shared.security.SystemRole.USER)).value();
        String malformed="synthetic-invalid-cookie";
        var tokens=java.util.Arrays.asList(null,malformed,expired,revoked.accessToken().value(),active.accessToken().value());
        final String ip="192.0.2.90";
        for(String token:tokens) {
            var imageReq=withCookie(get(imagePath),token,ip);
            http.perform(imageReq).andExpect(status().isOk()).andExpect(content().bytes(bytes))
                .andExpect(header().string("Cache-Control","no-store")).andExpect(content().contentType("image/jpeg"));
            http.perform(withCookie(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.head(imagePath),token,ip))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"));
            http.perform(withCookie(get(slotPath),token,ip)).andExpect(status().isOk())
                .andExpect(jsonPath("$.slots.length()").value(4));
            // Protected route still requires valid browser session.
            http.perform(withCookie(get("/api/v1/me"),token,ip))
                .andExpect(token!=null&&token.equals(active.accessToken().value()) ? status().isOk():status().isUnauthorized());
        }
        for(String token:List.of(malformed,expired,revoked.accessToken().value())) {
            // An explicitly supplied Authorization bearer never downgrades to guest,
            // even when a normal browser session cookie is also present.
            http.perform(withCookie(get(imagePath),active.accessToken().value(),ip).header("Authorization","Bearer "+token))
                .andExpect(status().isUnauthorized());
            http.perform(withCookie(get(slotPath),active.accessToken().value(),ip).header("Authorization","Bearer "+token))
                .andExpect(status().isUnauthorized());
        }
        http.perform(withCookie(get(imagePath),malformed,ip).header("Authorization","Bearer "+active.accessToken().value()))
            .andExpect(status().isOk()).andExpect(content().bytes(bytes));
        http.perform(withCookie(get(slotPath),malformed,ip).header("Authorization","Bearer "+active.accessToken().value()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.slots.length()").value(4));
        final String fresh="192.0.2.91";
        http.perform(withCookie(get("/api/v1/catalog/items/"+f.hidden+"/images/"+img),malformed,fresh))
            .andExpect(status().isNotFound());
        http.perform(withCookie(get("/api/v1/catalog/items/"+f.rated+"/images/"+UUID.randomUUID()),malformed,fresh))
            .andExpect(status().isNotFound());
        // Broad/public-but-potentially-personalized, malformed and private
        // routes are not covered by this narrow cookie-independent allowlist.
        http.perform(withCookie(get("/api/v1/catalog/items/not-a-uuid/images/"+img),malformed,fresh))
            .andExpect(status().isUnauthorized());
        http.perform(withCookie(get("/api/v1/catalog/items/"+f.rated),malformed,fresh))
            .andExpect(status().isUnauthorized());
        http.perform(withCookie(get("/api/v1/catalog/items/"+f.rated),active.accessToken().value(),fresh))
            .andExpect(status().isOk());
        http.perform(withCookie(get("/api/v1/merchants/"+UUID.randomUUID()+"/catalog-items/"+f.rated+"/images/"+img),malformed,fresh))
            .andExpect(status().isUnauthorized());
        http.perform(withCookie(get("/api/v1/admin/catalog-items/"+f.rated+"/images/"+img),malformed,fresh))
            .andExpect(status().isUnauthorized());
        // HEAD for the image intentionally matches GET; slots HEAD was
        // never public and remains protected.
        http.perform(withCookie(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.head(slotPath),malformed,fresh))
            .andExpect(status().isUnauthorized());
    }

    private MockHttpServletRequestBuilder withCookie(MockHttpServletRequestBuilder request,String token,String ip) {
        request.with(r->{r.setRemoteAddr(ip);return r;});
        if(token!=null) request.cookie(new jakarta.servlet.http.Cookie(authProperties.cookies().accessName(),token));
        return request;
    }

    private JsonNode body(MockHttpServletRequestBuilder request,String ip) throws Exception {
        return json.readTree(http.perform(request.with(r->{r.setRemoteAddr(ip);return r;}))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }
    private List<String> ids(JsonNode nodes) {
        List<String> ids=new ArrayList<>();
        nodes.forEach(n->ids.add(n.path("id").asText()));
        return ids;
    }
    private JsonNode find(JsonNode nodes,UUID id){
        for(var n:nodes) if(n.path("id").asText().equals(id.toString()))return n;
        throw new AssertionError("Missing node "+id);
    }
    private UUID category(UUID parent,String status){
        UUID id=UUID.randomUUID();
        db.update("insert into categories(id,parent_id,name,slug,catalog_type,status,sort_order,version) values (?,?,?,?,'PRODUCT',?,0,0)",id,parent,"Fixture "+id,"test-"+id,status);
        return id;
    }
    private UUID area(UUID parent,String status){
        UUID id=UUID.randomUUID();
        db.update("insert into location_areas(id,parent_id,area_type,name,slug,status,sort_order,created_at,updated_at,version) values (?,?,'ZONE',?,?,?,0,now(),now(),0)",id,parent,"Fixture "+id,"test-"+id,status);
        return id;
    }
    private record Fixture(UUID rated,UUID unrated,UUID hidden,UUID unavailable){}
    private Fixture fixture(){
        UUID merchant=UUID.randomUUID(),location=UUID.randomUUID(),category=category(null,"ACTIVE");
        db.update("insert into merchant_profiles(id,name,slug,merchant_status,moderation_status,created_at,updated_at,version) values (?,? ,?,'ACTIVE','APPROVED',now(),now(),0)",merchant,"Fixture shop","fixture-"+merchant);
        db.update("insert into merchant_locations(id,merchant_profile_id,name,address_text,geo_point,pin_source,timezone,location_status,pickup_enabled,seller_delivery_enabled,service_enabled,minimum_delivery_order,currency_code,created_at,updated_at,version) values (?,?,?,?,"+
                "ST_GeogFromText('SRID=4326;POINT(106.7 10.8)'),'GPS','Asia/Ho_Chi_Minh','ACTIVE',true,false,false,0,'VND',now(),now(),0)",location,merchant,"Fixture branch","Fixture address");
        UUID rated=item(merchant,location,category,"APPROVED",true),unrated=item(merchant,location,category,"APPROVED",true),
                hidden=item(merchant,location,category,"HIDDEN",true),unavailable=item(merchant,location,category,"APPROVED",false);
        for(UUID ratedId:List.of(rated,hidden,unavailable))
            db.update("insert into catalog_item_rating_stats(catalog_item_id,review_count,rating_sum,average_rating,updated_at) values (?,2,9,4.50,now())",ratedId);
        return new Fixture(rated,unrated,hidden,unavailable);
    }
    private UUID item(UUID merchant,UUID location,UUID category,String moderation,boolean available){
        UUID id=UUID.randomUUID(),variant=UUID.randomUUID(),offer=UUID.randomUUID();
        db.update("insert into catalog_items(id,merchant_profile_id,item_type,listing_kind,primary_category_id,name,slug,listing_status,moderation_status,created_at,updated_at,version) values (?,?,'PRODUCT','STANDARD',?,?,?,'ACTIVE',?,now(),now(),0)",id,merchant,category,"Fixture product","test-"+id,moderation);
        db.update("insert into variants(id,catalog_item_id,variant_name,is_default,variant_status,sort_order,created_at,updated_at,version) values (?,?,?,true,'ACTIVE',0,now(),now(),0)",variant,id,"Variant");
        db.update("insert into location_variants(id,merchant_location_id,variant_id,price,currency_code,is_available,inventory_mode,created_at,updated_at,version) values (?,?,?,10000,'VND',?,'UNTRACKED',now(),now(),0)",offer,location,variant,available);
        return id;
    }
}
