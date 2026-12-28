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
}
