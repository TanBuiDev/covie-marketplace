package vn.covie.promotions;

import java.time.Instant;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.covie.promotions.application.DealService;
import vn.covie.catalog.application.PublicMerchantCatalogService;
import vn.covie.merchants.security.MerchantAccessPolicy;
import static org.mockito.Mockito.*;
import static org.assertj.core.api.Assertions.assertThat;

class DealSandboxGuardTest {
    @ParameterizedTest
    @CsvSource({"test,false","prod,true","staging,true","local+prod,true","demo,true","local+staging,true"})
    void disabledProfilesCannotExposeOrPriceCampaigns(String profiles,boolean flag) {
        var env=new MockEnvironment().withProperty("covie.growth.sandbox",Boolean.toString(flag));
        env.setActiveProfiles(profiles.split("\\+"));
        var db=mock(JdbcTemplate.class);
        var service=new DealService(db,mock(MerchantAccessPolicy.class),mock(PublicMerchantCatalogService.class),
                ()->Instant.EPOCH,env);
        assertThat(service.feed(null).enabled()).isFalse();
        assertThat(service.feed(null).offers()).isEmpty();
        assertThat(service.salePrices(java.util.UUID.randomUUID(),java.util.UUID.randomUUID(),
                java.util.Map.of(java.util.UUID.randomUUID(),new vn.covie.shared.money.Money(10000,"VND")))).isEmpty();
        assertThat(service.listingPromotions(java.util.List.of(new DealService.SummaryCandidate(
                java.util.UUID.randomUUID(),java.util.UUID.randomUUID(),null,new vn.covie.shared.money.Money(10000,"VND"))))).isEmpty();
        verifyNoInteractions(db);
    }

    @ParameterizedTest
    @CsvSource({"prod,true,true","staging,true,true","demo+prod,true,true","demo+local,true,true",
            "demo+test,true,true","demo+staging,true,true","demo,false,true","demo,true,false"})
    void completeAllowlistDoesNotOverrideProfileOrDoubleOptIn(String profiles,boolean sandbox,boolean release) {
        var env=demo(profiles,sandbox,release);
        var db=mock(JdbcTemplate.class);
        var service=new DealService(db,mock(MerchantAccessPolicy.class),mock(PublicMerchantCatalogService.class),()->Instant.EPOCH,env);
        assertThat(service.feed(null).enabled()).isFalse();
        verifyNoInteractions(db);
    }

    @org.junit.jupiter.api.Test
    void malformedOrEmptyAllowlistFailsClosedAndForeignMerchantDoesNotQueryDatabase() {
        for(String key:java.util.List.of("covie.growth.demo-merchant-ids","covie.growth.demo-item-ids")){
            for(String bad:java.util.List.of("","invalid-uuid","10000000-0000-4000-8000-000000000001,","1-1-1-1-1")){
                var env=demo("demo",true,true).withProperty(key,bad);
                var db=mock(JdbcTemplate.class);
                var service=new DealService(db,mock(MerchantAccessPolicy.class),mock(PublicMerchantCatalogService.class),()->Instant.EPOCH,env);
                assertThat(service.feed(null).enabled()).isFalse();
                verifyNoInteractions(db);
            }
        }
        var db=mock(JdbcTemplate.class);
        var service=new DealService(db,mock(MerchantAccessPolicy.class),mock(PublicMerchantCatalogService.class),()->Instant.EPOCH,demo("demo",true,true));
        assertThat(service.feed(java.util.UUID.randomUUID()).enabled()).isFalse();
        assertThat(service.salePrices(java.util.UUID.randomUUID(),java.util.UUID.randomUUID(),
                java.util.Map.of(java.util.UUID.randomUUID(),new vn.covie.shared.money.Money(10000,"VND")))).isEmpty();
        verifyNoInteractions(db);
    }

    private MockEnvironment demo(String profiles,boolean sandbox,boolean release){
        var env=new MockEnvironment().withProperty("covie.growth.sandbox",Boolean.toString(sandbox))
                .withProperty("covie.growth.demo-release-approved",Boolean.toString(release))
                .withProperty("covie.growth.demo-merchant-ids","10000000-0000-4000-8000-000000000001")
                .withProperty("covie.growth.demo-item-ids","20000000-0000-4000-8000-000000000001");
        env.setActiveProfiles(profiles.split("\\+"));
        return env;
    }
}
