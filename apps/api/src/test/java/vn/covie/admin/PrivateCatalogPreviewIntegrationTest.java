package vn.covie.admin;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import vn.covie.media.storage.ObjectStorage;
import org.springframework.test.web.servlet.MockMvc;
import vn.covie.auth.application.InitialSessionIssuer;
import vn.covie.auth.model.DeviceMetadata;
import vn.covie.catalog.model.*;
import vn.covie.catalog.persistence.*;
import vn.covie.merchants.model.MerchantProfileEntity;
import vn.covie.merchants.persistence.MerchantProfileRepository;
import vn.covie.media.model.MediaAssetEntity;
import vn.covie.media.model.MediaPurpose;
import vn.covie.media.persistence.MediaAssetRepository;
import vn.covie.shared.security.SystemRole;
import vn.covie.merchants.model.MerchantMembershipEntity;
import vn.covie.merchants.model.MerchantLocationEntity;
import vn.covie.merchants.model.MerchantRole;
import vn.covie.merchants.persistence.MerchantMembershipRepository;
import vn.covie.merchants.persistence.MerchantLocationRepository;
import vn.covie.support.PostgresIntegrationTest;
import vn.covie.users.model.SystemRoleAssignmentEntity;
import vn.covie.users.model.UserEntity;
import vn.covie.users.persistence.SystemRoleAssignmentRepository;
import vn.covie.users.persistence.UserRepository;

@AutoConfigureMockMvc
@SpringBootTest(properties = { "covie.social-v2.admin-reads-enabled=true", "covie.production.public-url=", "covie.outbox.max-events-per-poll=0" })
class PrivateCatalogPreviewIntegrationTest extends PostgresIntegrationTest {
    @Autowired MockMvc mvc;
    @MockitoBean ObjectStorage objectStore;
    @Autowired UserRepository users;
    @Autowired SystemRoleAssignmentRepository roles;
    @Autowired InitialSessionIssuer issuer;
    @Autowired MerchantProfileRepository merchants;
    @Autowired CategoryRepository categories;
    @Autowired CatalogItemRepository items;
    @Autowired CatalogItemMediaRepository itemMedia;
    @Autowired MediaAssetRepository assets;
    @Autowired MerchantMembershipRepository memberships;
    @Autowired MerchantLocationRepository locations;
    @Autowired VariantRepository variants;
    @Autowired LocationVariantRepository offers;

    private String token(boolean admin) {
        UUID userId = UUID.randomUUID();
        users.saveAndFlush(UserEntity.active(userId,"Catalog reader",Instant.now()));
        if (admin) roles.saveAndFlush(SystemRoleAssignmentEntity.assign(
                UUID.randomUUID(),userId,SystemRole.ADMIN,Instant.now()));
        return "Bearer " + issuer.issue(userId,new DeviceMetadata("Test","Admin catalog")).accessToken().value();
    }

    @Test void privateCatalogImageFollowsOwnerMerchantAdminAndPublicationVisibility() throws Exception {
        Instant now = Instant.now();
        UUID ownerId = UUID.randomUUID(), merchantId = UUID.randomUUID(), imageId = UUID.randomUUID();
        users.saveAndFlush(UserEntity.active(ownerId, "Test catalog owner", now));
        String owner = "Bearer " + issuer.issue(ownerId,new DeviceMetadata("Test","U3 preview")).accessToken().value();
        String unrelated = token(false), admin = token(true);
        merchants.saveAndFlush(MerchantProfileEntity.create(merchantId, "Test shop", "private-gallery-"+merchantId, now));
        memberships.saveAndFlush(MerchantMembershipEntity.active(UUID.randomUUID(),
                merchantId, ownerId, MerchantRole.OWNER, now));
        UUID categoryId = categories.saveAndFlush(CategoryEntity.create(UUID.randomUUID(),null,
                "Private gallery","private-gallery-"+UUID.randomUUID(),CategoryCatalogType.PRODUCT,CategoryStatus.ACTIVE,0)).getId();
        var item = items.saveAndFlush(CatalogItemEntity.create(UUID.randomUUID(),merchantId,CatalogItemType.PRODUCT,
                ListingKind.STANDARD,categoryId,"Photo fixture","photo-fixture-"+UUID.randomUUID(),"Fixture",now));
        byte[] sample = { (byte)0xff, (byte)0xd8, (byte)0xff, (byte)0xd9 };
        String key = "u3-catalog/catalog/"+imageId+".jpg";
        var image = MediaAssetEntity.pending(imageId,ownerId,key,MediaPurpose.CATALOG_IMAGE,"image/jpeg",sample.length,
                now.plusSeconds(3600),now);
        image.markReady(now);
        assets.saveAndFlush(image);
        org.mockito.Mockito.when(objectStore.openRange(key,0,sample.length-1,sample.length))
                .thenAnswer(invocation -> new java.io.ByteArrayInputStream(sample));
        String preview = "/api/v1/media/"+imageId+"/catalog-preview";
        mvc.perform(get(preview)).andExpect(status().isUnauthorized());
        mvc.perform(get(preview).header("Authorization",unrelated)).andExpect(status().isNotFound());
        mvc.perform(get(preview).header("Authorization",owner)).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control","no-store")).andExpect(content().bytes(sample));

        String sellerItem = "/api/v1/merchants/"+merchantId+"/catalog-items/"+item.getId();
        String adminItem = "/api/v1/admin/catalog-items/"+item.getId();
        String publicItem = "/api/v1/catalog/items/"+item.getId();
        String suffix = "/images/"+imageId;
        mvc.perform(get(adminItem+suffix).header("Authorization",admin)).andExpect(status().isNotFound());
        itemMedia.saveAndFlush(CatalogItemMediaEntity.image(item,image,0,true));
        mvc.perform(get(sellerItem).header("Authorization",owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.media[0].url").value(sellerItem+suffix));
        mvc.perform(get(sellerItem+suffix).header("Authorization",owner)).andExpect(status().isOk()).andExpect(content().bytes(sample));
        mvc.perform(get(sellerItem+suffix).header("Authorization",unrelated)).andExpect(status().isNotFound());
        mvc.perform(get(adminItem).header("Authorization",admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.media[0].url").value(adminItem+suffix));
        mvc.perform(get(adminItem+suffix).header("Authorization",admin)).andExpect(status().isOk()).andExpect(content().bytes(sample));
        mvc.perform(get(adminItem+suffix).header("Authorization",unrelated)).andExpect(status().isForbidden());
        mvc.perform(get(publicItem+suffix)).andExpect(status().isNotFound());

        var location = locations.saveAndFlush(MerchantLocationEntity.create(UUID.randomUUID(),
                merchantId,"Main","1 CoVie",10.8,106.7,now));
        var variant = variants.saveAndFlush(VariantEntity.createDefault(UUID.randomUUID(),item.getId(),"Default",now));
        offers.saveAndFlush(LocationVariantEntity.create(UUID.randomUUID(),location.getId(),variant.getId(),25000,"VND",
                true,InventoryMode.UNTRACKED,null,now));
        item.publish(now);
        items.saveAndFlush(item);
        mvc.perform(get(publicItem)).andExpect(status().isOk())
                .andExpect(jsonPath("$.media[0].url").value(publicItem+suffix));
        mvc.perform(get(publicItem+suffix)).andExpect(status().isOk()).andExpect(content().contentType("image/jpeg"))
                .andExpect(content().bytes(sample));
        item = items.findById(item.getId()).orElseThrow();
        item.hide(now);
        items.saveAndFlush(item);
        mvc.perform(get(publicItem+suffix)).andExpect(status().isNotFound());
    }
}
