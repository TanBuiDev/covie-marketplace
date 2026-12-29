package vn.covie.database;

import static org.assertj.core.api.Assertions.*;
import java.util.UUID;
import java.util.Map;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

class NeedV051RestoreUpgradeTest {
    @Test void dumpRestorePopulatedV050ThenMigrateOneStepAndValidateAgain() throws Exception {
        try (var pg=new PostgreSQLContainer<>(DockerImageName.parse("postgis/postgis:18-3.6").asCompatibleSubstituteFor("postgres"))
                .withDatabaseName("need_v050").withUsername("fixture").withPassword("isolated-fixture")) {
            pg.start();
            var oldDb=new DriverManagerDataSource(pg.getJdbcUrl(),pg.getUsername(),pg.getPassword());
            var cfg=Map.of("flyway.postgresql.transactional.lock","false");
            var prior=Flyway.configure().configuration(cfg).dataSource(oldDb).target("050").load();
            prior.migrate(); prior.validate();
            var old=new JdbcTemplate(oldDb);
            UUID buyer=UUID.randomUUID(), need=UUID.randomUUID();
            old.update("insert into users(id,display_name,account_status,created_at,updated_at) values (?,'Old buyer','ACTIVE',now(),now())",buyer);
            UUID category=old.queryForObject("select id from categories where catalog_type in ('PRODUCT','BOTH') order by id limit 1",UUID.class);
            String insert="""
                insert into need_requests(id,buyer_user_id,need_type,category_id,title,query_text,geo_point,
                location_snapshot,search_radius_meters,request_status,expires_at,created_at,updated_at)
                values (?,?,'PRODUCT',?,'Old request','legitimate post',ST_SetSRID(ST_MakePoint(106.7,10.8),4326),
                       '{}',5000,'ACTIVE',now()+interval '7 days',now(),now())
                """;
            old.update(insert,need,buyer,category);
            var before=old.queryForMap("select title,created_at,expires_at,request_status from need_requests where id=?",need);
            var history=old.queryForList("select version,script,checksum from flyway_schema_history order by installed_rank");
            assertThat(pg.execInContainer("pg_dump","-U",pg.getUsername(),"-Fc","-f","/tmp/need.dump","need_v050").getExitCode()).isZero();
            assertThat(pg.execInContainer("createdb","-U",pg.getUsername(),"need_restored").getExitCode()).isZero();
            assertThat(pg.execInContainer("pg_restore","-U",pg.getUsername(),"--exit-on-error","-d","need_restored","/tmp/need.dump").getExitCode()).isZero();
            var restore=new DriverManagerDataSource(pg.getJdbcUrl().replace("/need_v050","/need_restored"),pg.getUsername(),pg.getPassword());
            var db=new JdbcTemplate(restore);
            assertThat(db.queryForList("select version,script,checksum from flyway_schema_history order by installed_rank")).isEqualTo(history);
            assertThat(db.queryForMap("select title,created_at,expires_at,request_status from need_requests where id=?",need)).isEqualTo(before);
            var config=Flyway.configure().configuration(cfg).dataSource(restore);
            new MigrationLineageConfiguration().customize(config);
            var candidate=config.load(); assertThat(candidate.migrate().migrationsExecuted).isOne();
            candidate.validate(); assertThat(candidate.info().current().getVersion().toString()).isEqualTo("051");
            assertThat(candidate.migrate().migrationsExecuted).isZero();
            assertThat(db.queryForList("select version,script,checksum from flyway_schema_history where version <> '051' order by installed_rank")).isEqualTo(history);
            assertThat(db.queryForMap("select title,created_at,expires_at,request_status from need_requests where id=?",need)).isEqualTo(before);
            assertThat(db.queryForMap("select listing_kind,budget_min_vnd,budget_max_vnd,desired_on from need_requests where id=?",need).values())
                    .containsOnlyNulls();
            assertThat(db.update(insert,UUID.randomUUID(),buyer,category)).isOne();
            assertThat(db.queryForObject("select count(*) from need_reference_images",Long.class)).isZero();
            assertThat(db.queryForObject("select count(*) from need_requests",Long.class)).isEqualTo(2L);
            assertThat(old.queryForObject("select count(*) from need_requests",Long.class)).isEqualTo(1L);
        }
    }
}
