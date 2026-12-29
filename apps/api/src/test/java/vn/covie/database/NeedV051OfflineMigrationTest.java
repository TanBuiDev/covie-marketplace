package vn.covie.database;

import static org.assertj.core.api.Assertions.*;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

class NeedV051OfflineMigrationTest {
    @Test void requiresExactCanonicalMigrationResourceBytes() throws Exception {
        try (var in = NeedV051OfflineMigrationTest.class.getResourceAsStream(
                    "/db/migration/future/V051__need_composer.sql")) {
            assertThat(in).isNotNull();
            byte[] canonical = in.readAllBytes();
            NeedV051OfflineMigration.verifyResourceBytes(canonical);
            byte[] crlf = new String(canonical, StandardCharsets.UTF_8)
                    .replace("\n", "\r\n").getBytes(StandardCharsets.UTF_8);
            assertThat(crlf).isNotEqualTo(canonical);
            assertThatThrownBy(() -> NeedV051OfflineMigration.verifyResourceBytes(crlf))
                    .isInstanceOf(IllegalStateException.class);
        }
    }

    @Test void offlineOnlyOneVersionAndNoNeedOrCommerceDataChanges() throws Exception {
        try (var pg = new PostgreSQLContainer<>(DockerImageName.parse("postgis/postgis:18-3.6")
                .asCompatibleSubstituteFor("postgres"))
                .withDatabaseName("covie_v051_rehearsal_test")
                .withUsername("fixture").withPassword("isolated-fixture")) {
            pg.start();
            for (boolean social : new boolean[]{false, true}) {
                String name = social ? "covie_v051_social_source" : pg.getDatabaseName();
                String clone = social ? "covie_v051_social_clone" : "covie_v051_canonical_clone";
                if (social) assertThat(pg.execInContainer("createdb","-U",pg.getUsername(),name).getExitCode()).isZero();
                var source = new DriverManagerDataSource(pg.getJdbcUrl().replace("/"+pg.getDatabaseName(),"/"+name),
                    pg.getUsername(),pg.getPassword());
                var cfg = Map.of("flyway.postgresql.transactional.lock", "false");
                var config = Flyway.configure().configuration(cfg).dataSource(source).target("050");
                if (social) config.locations("classpath:db/migration-social","classpath:db/migration/future");
                config.load().migrate();
                var jdbc = new JdbcTemplate(source);
                UUID buyer = UUID.randomUUID(), requestId = UUID.randomUUID();
                jdbc.update("insert into users(id,display_name,account_status,created_at,updated_at) values (?,'Buyer','ACTIVE',now(),now())", buyer);
                UUID category = jdbc.queryForObject("select id from categories where catalog_type in ('PRODUCT','BOTH') order by id limit 1",UUID.class);
                jdbc.update("""
                    insert into need_requests(id,buyer_user_id,need_type,category_id,title,query_text,geo_point,
                    location_snapshot,search_radius_meters,request_status,expires_at,created_at,updated_at)
                    values (?,?,'PRODUCT',?,'Request','Product',ST_SetSRID(ST_MakePoint(106.7,10.8),4326),
                           '{}',5000,'ACTIVE',now()+interval '7 days',now(),now())
                    """, requestId,buyer,category);
                var before = NeedV051OfflineMigration.inspect(source, name);
                assertThat(before.version()).isEqualTo(50);
                String dump="/tmp/"+name+".dump";
                assertThat(pg.execInContainer("pg_dump","-U",pg.getUsername(),"-Fc","-f",dump,name).getExitCode()).isZero();
                assertThat(pg.execInContainer("pg_restore","--list",dump).getExitCode()).isZero();
                assertThat(pg.execInContainer("createdb","-U",pg.getUsername(),clone).getExitCode()).isZero();
                assertThat(pg.execInContainer("pg_restore","-U",pg.getUsername(),"--exit-on-error","-d",clone,dump).getExitCode()).isZero();
                var ds = new DriverManagerDataSource(pg.getJdbcUrl().replace("/"+pg.getDatabaseName(),"/"+clone),
                    pg.getUsername(),pg.getPassword());
                assertThat(NeedV051OfflineMigration.inspect(ds,clone)).isEqualTo(before);
                assertThatThrownBy(() -> NeedV051OfflineMigration.apply(ds,clone,"0".repeat(64)))
                    .isInstanceOf(IllegalStateException.class);
                try (var extra = ds.getConnection()) {
                    assertThatThrownBy(() -> NeedV051OfflineMigration.apply(ds,clone,before.digest()))
                        .isInstanceOf(IllegalStateException.class);
                }
                assertThat(NeedV051OfflineMigration.inspect(ds,clone)).isEqualTo(before);
                var after = NeedV051OfflineMigration.apply(ds,clone,before.digest());
                assertThat(after.version()).isEqualTo(51);
                assertThat(after.business()).isEqualTo(before.business());
                assertThat(after.history()).isEqualTo(before.history());
                assertThat(NeedV051OfflineMigration.inspect(ds,clone)).isEqualTo(after);
                assertThat(NeedV051OfflineMigration.inspect(source,name)).isEqualTo(before);
                assertThatThrownBy(() -> NeedV051OfflineMigration.apply(ds,clone,after.digest()))
                    .isInstanceOf(IllegalStateException.class);
                new JdbcTemplate(ds).update("update need_requests set listing_kind='RESALE' where id=?",requestId);
                assertThatThrownBy(() -> NeedV051OfflineMigration.inspect(ds,clone))
                    .isInstanceOf(IllegalStateException.class);
            }
        }
    }
}
