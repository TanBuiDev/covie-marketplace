package vn.covie.admin;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

class AdminCatalogDemoProfileTest {
    private static final String READS = "covie.social-v2.admin-reads-enabled";
    private static final String CASES = "covie.social-v2.admin-case-opening-enabled";
    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withInitializer(new ConfigDataApplicationContextInitializer());

    @Test void demoEnablesOnlyCatalogReads() {
        runner.withPropertyValues("spring.profiles.active=demo").run(context -> {
            assertThat(context.getEnvironment().getProperty(READS, Boolean.class, false)).isTrue();
            assertThat(context.getEnvironment().getProperty(CASES, Boolean.class, false)).isFalse();
        });
    }

    @Test void demoCanExplicitlyDisableReads() {
        runner.withPropertyValues("spring.profiles.active=demo", "COVIE_SOCIAL_V2_ADMIN_READS_ENABLED=false")
                .run(context -> assertThat(context.getEnvironment().getProperty(READS, Boolean.class, false)).isFalse());
    }

    @Test void productionStillDefaultsToDisabled() {
        runner.withPropertyValues("spring.profiles.active=prod").run(context -> {
            assertThat(context.getEnvironment().getProperty(READS, Boolean.class, false)).isFalse();
            assertThat(context.getEnvironment().getProperty(CASES, Boolean.class, false)).isFalse();
        });
    }
}
