package vn.covie.catalog.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Path;
import java.nio.file.Files;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.config.AutowireCapableBeanFactory;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

/** Opt-in contract across the actual Next server, Spring controller and disposable PostGIS. */
@EnabledIfSystemProperty(named = "covie.test.discovery-browser", matches = "true")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.DEFINED_PORT,
        properties = {"server.address=127.0.0.1", "server.port=${covie.test.discovery-api-port:18132}"})
@DirtiesContext
@ActiveProfiles("test")
@Testcontainers
class CatalogDiscoveryBrowserIntegrationTest {
    // This fixture must commit to be visible to the HTTP server. Never share its
    // database with other Spring tests, even when opting into a full acceptance run.
    @Container static final PostgreSQLContainer<?> DATABASE = new PostgreSQLContainer<>(
            DockerImageName.parse("postgis/postgis:18-3.6").asCompatibleSubstituteFor("postgres"));

    @DynamicPropertySource static void database(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", DATABASE::getJdbcUrl);
        properties.add("spring.datasource.username", DATABASE::getUsername);
        properties.add("spring.datasource.password", DATABASE::getPassword);
    }
    @Autowired TransactionTemplate transactions;
    @Autowired AutowireCapableBeanFactory factory;
    @Autowired JdbcTemplate jdbc;
    @Autowired vn.covie.catalog.application.CatalogSearchDocumentService search;

    @Test void storefrontAgreesWithActualCatalogOrder() throws Exception {
        var fixture = factory.createBean(CatalogDistributionSeed.class);
        transactions.executeWithoutResult(tx -> {
            fixture.seed(181);
            // Bulk test setup bypasses the merchant create endpoint, so build its real search documents.
            jdbc.queryForList("select id from distribution_fixture", java.util.UUID.class).forEach(search::rebuild);
            // Geographic setup belongs only to the isolated Testcontainer: use the real
            // storefront's default public center; each test store is a little farther away.
            jdbc.update("""
                    update merchant_locations l set geo_point=st_setsrid(
                      st_makepoint(106.7145 + s.seq * 0.001,10.8012),4326)::geography
                    from (select loc,row_number() over(order by loc) seq
                          from (select distinct loc from distribution_fixture) x) s where l.id=s.loc
                    """);
        });
        var web = Path.of("..", "web-mercur").toAbsolutePath().normalize();
        var log = Path.of("target", "catalog-discovery-real-browser.log").toAbsolutePath();
        var builder = new ProcessBuilder("node", "scripts/qa/catalog-discovery-real-browser.mjs")
                .directory(web.toFile()).redirectErrorStream(true).redirectOutput(log.toFile());
        builder.environment().put("COVIE_TEST_API_PORT", System.getProperty("covie.test.discovery-api-port", "18132"));
        var probe = builder.start();
        try {
            assertThat(probe.waitFor(3, TimeUnit.MINUTES)).as("bounded real browser run").isTrue();
            var output = Files.readString(log);
            assertThat(probe.exitValue()).as("headless acceptance: %s", output).isZero();
            output.lines().filter(line -> line.startsWith("Actual Next/Spring/PostGIS:"))
                    .forEach(System.out::println);
        } finally {
            if (probe.isAlive()) {
                probe.descendants().forEach(ProcessHandle::destroy);
                probe.destroy();
            }
        }
    }
}
