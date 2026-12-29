package vn.covie.database;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.HexFormat;
import java.util.Map;
import java.util.Properties;
import java.util.Set;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

/**
 * Explicit V051 offline-only operator. Uses the candidate classpath, no Spring context,
 * HTTP listener, scheduler, outbox, cache, storage or external service.
 * Not a release installer; invoke only within the reviewed, quiesced maintenance gate.
 */
public final class NeedV051OfflineMigration {
    private static final String SCRIPT = "V051__need_composer.sql";
    private static final String RESOURCE = "/db/migration/future/" + SCRIPT;
    private static final String SQL_SHA = "127f1a8378e8b4e45a672e95fda2bafbbf6a430de463ddb5a77c53277b2301e6";
    private static final Set<String> TABLES = Set.of(
        "catalog_items", "variants", "location_variants", "inventory_balances",
        "inventory_reservations", "inventory_movements", "merchant_deals", "order_deals",
        "orders", "order_items", "order_events", "need_requests", "need_responses",
        "need_response_items", "reviews", "notifications", "notification_deliveries",
        "outbox_events", "media_assets", "system_setting_history"
    );

    private NeedV051OfflineMigration() {}

    public static void main(String[] args) {
        try {
            check(args.length == 2 || args.length == 5);
            String action = args[0], db = args[1];
            check(db.equals("covie_demo") || db.matches("covie_v051_rehearsal_[a-z0-9]{1,24}"));
            String jdbc = requiredEnv("DB_URL");
            // No query-string overrides, remote hosts, embedded credentials or ambiguous target.
            String port = db.equals("covie_demo") ? "5433" : "55351";
            check(jdbc.equals("jdbc:postgresql://127.0.0.1:" + port + "/" + db)
                || jdbc.equals("jdbc:postgresql://localhost:" + port + "/" + db));
            var ds = new DriverManagerDataSource(jdbc, requiredEnv("DB_USERNAME"), requiredEnv("DB_PASSWORD"));
            var properties = new Properties();
            properties.setProperty("options", "-c lock_timeout=5s -c statement_timeout=120s");
            ds.setConnectionProperties(properties);
            verifyTarget(ds, db);
            if ("inspect".equals(action) && args.length == 2) {
                var result = inspect(ds, db);
                print(result);
            } else {
                // snapshot, restored snapshot and verified dump checksums bind the separately
                // authorized plan; this confirmation is not proof of owner approval/restore.
                check("apply-v051".equals(action) && args.length == 5);
                check("V051-OFFLINE-MAINTENANCE".equals(requiredEnv("COVIE_V051_OPERATOR_CONFIRM")));
                check(isDigest(args[2]) && args[2].equals(args[3]) && isDigest(args[4]));
                print(apply(ds, db, args[2]));
            }
        } catch (Exception ignored) {
            // Never echo command-line data, SQL exceptions, credentials or private rows.
            System.err.println("V051 offline operation refused or failed; preserve evidence, inspect state before recovery.");
            System.exit(1);
        }
    }

    private static void print(Snapshot result) throws Exception {
        System.out.println("version=" + result.version());
        System.out.println("history_sha256=" + result.history());
        System.out.println("business_sha256=" + result.business());
        System.out.println("snapshot_sha256=" + result.digest());
    }

    private static String requiredEnv(String name) {
        var value = System.getenv(name);
        check(value != null && !value.isBlank());
        return value;
    }

    private static boolean isDigest(String value) {
        return value != null && value.matches("[0-9a-f]{64}");
    }

    private static void check(boolean condition) {
        if (!condition) throw new IllegalStateException("V051 offline precondition failed");
    }

    private static MessageDigest sha() throws Exception {
        return MessageDigest.getInstance("SHA-256");
    }

    private static String digest(String text) throws Exception {
        return HexFormat.of().formatHex(sha().digest(text.getBytes(StandardCharsets.UTF_8)));
    }

    static void verifyTarget(DataSource ds, String db) throws Exception {
        try (var c = ds.getConnection()) {
            c.setReadOnly(true);
            check(db.equals(single(c, "select current_database()")));
            check("public".equals(single(c, "select current_schema()")));
            // No other client sessions at target, including idle pool clients. The operator
            // must keep admissions/writers fenced until migration exits; this is a snapshot.
            check("0".equals(single(c, """
                select count(*)::text from pg_stat_activity where datname=current_database()
                and pid<>pg_backend_pid() and backend_type='client backend'
                """)));
        }
    }

    private static String single(Connection c, String sql) throws SQLException {
        try (var statement = c.createStatement(); var row = statement.executeQuery(sql)) {
            check(row.next());
            var result = row.getString(1);
            check(!row.next());
            return result;
        }
    }

    static Flyway flyway(DataSource ds) { return flyway(ds, null); }

    private static Flyway flyway(DataSource ds, String target) {
        var config = Flyway.configure().dataSource(ds)
            .defaultSchema("public").schemas("public").table("flyway_schema_history")
            .validateOnMigrate(true).baselineOnMigrate(false).cleanDisabled(true).outOfOrder(false)
            .configuration(Map.of("flyway.postgresql.transactional.lock", "false"));
        if (target != null) config.target(target);
        new MigrationLineageConfiguration().customize(config);
        return config.load();
    }

    private static void verifyResource() throws Exception {
        try (var in = NeedV051OfflineMigration.class.getResourceAsStream(RESOURCE)) {
            check(in != null);
            // Local Windows checkout may use CRLF. CI operator preflight enforces raw
            // artifact bytes; this local test guard pins LF-normalized content.
            var sql = new String(in.readAllBytes(), StandardCharsets.UTF_8).replace("\r\n", "\n");
            check(SQL_SHA.equals(digest(sql)));
        }
    }

    private static void validateHistoryRows(Connection c, int version) throws Exception {
        int expected = 1;
        try (var s = c.createStatement(); var rs = s.executeQuery("""
            select version,checksum,success,script,type from public.flyway_schema_history
            order by installed_rank
            """)) {
            while (rs.next()) {
                check(rs.getBoolean("success") && "SQL".equals(rs.getString("type"))
                    && rs.getObject("checksum") != null && rs.getString("version") != null);
                check(Integer.parseInt(rs.getString("version")) == expected);
                if (expected == 51) check(SCRIPT.equals(rs.getString("script")) || ("future/" + SCRIPT).equals(rs.getString("script")));
                expected++;
            }
        }
        check(expected == version + 1);
    }

    private static String rowsDigest(Connection c, String sql) throws Exception {
        var sha = sha();
        try (var s = c.createStatement()) {
            s.setFetchSize(512);
            try (ResultSet rs = s.executeQuery(sql)) {
                long count = 0;
                while (rs.next()) {
                    // Fixed-width server-side SHA-256 of one JSONB row; no private row data
                    // crosses the JDBC channel. Count also participates in the digest.
                    String row = rs.getString(1);
                    check(isDigest(row));
                    sha.update(row.getBytes(StandardCharsets.US_ASCII));
                    count++;
                }
                sha.update(Long.toString(count).getBytes(StandardCharsets.US_ASCII));
            }
        }
        return HexFormat.of().formatHex(sha.digest());
    }

    private static String hashJson(String expression) {
        return "encode(sha256(convert_to((" + expression + ")::text,'UTF8')),'hex')";
    }

    static Snapshot inspect(DataSource ds, String db) throws Exception {
        verifyResource();
        verifyTarget(ds, db);
        Snapshot result;
        try (var c = ds.getConnection()) {
            c.setReadOnly(true);
            c.setTransactionIsolation(Connection.TRANSACTION_REPEATABLE_READ);
            c.setAutoCommit(false);
            try (var s = c.createStatement()) {
                s.execute("set local time zone 'UTC'");
                s.execute("set local statement_timeout = '90s'");
                s.execute("set local lock_timeout = '5s'");
            }
            var version = Integer.parseInt(single(c, """
                select max(version::int)::text from public.flyway_schema_history
                where success
                """));
            check(version == 50 || version == 51);
            validateHistoryRows(c, version);

            var histExpr = hashJson("to_jsonb(h)");
            var history = rowsDigest(c, "select " + histExpr
                + " from public.flyway_schema_history h where version::int<=50 order by installed_rank");
            var business = sha();
            for (var table : TABLES.stream().sorted().toList()) {
                String expr = table.equals("need_requests")
                    ? "to_jsonb(t)-array['listing_kind','budget_min_vnd','budget_max_vnd','desired_on']"
                    : "to_jsonb(t)";
                var rowHash = rowsDigest(c, "select " + hashJson(expr)
                    + " from public.\"" + table + "\" t order by 1");
                business.update((table + "=" + rowHash + "\n").getBytes(StandardCharsets.US_ASCII));
            }
            if (version == 50) {
                check("0".equals(single(c, """
                    select count(*)::text from information_schema.columns
                    where table_schema='public' and table_name='need_requests'
                    and column_name in ('listing_kind','budget_min_vnd','budget_max_vnd','desired_on')
                    """)));
                check("true".equals(single(c, "select (to_regclass('public.need_reference_images') is null)::text")));
            } else {
                check("4".equals(single(c, """
                    select count(*)::text from information_schema.columns
                    where table_schema='public' and table_name='need_requests'
                    and column_name in ('listing_kind','budget_min_vnd','budget_max_vnd','desired_on')
                    and is_nullable='YES'
                    """)));
                check("2".equals(single(c, """
                    select count(*)::text from pg_constraint
                    where conrelid='public.need_requests'::regclass and convalidated
                    and conname in ('ck_need_listing_kind','ck_need_budget')
                    """)));
                check("0".equals(single(c, """
                    select count(*)::text from public.need_requests where
                    listing_kind is not null or budget_min_vnd is not null
                    or budget_max_vnd is not null or desired_on is not null
                    """)));
                check("0".equals(single(c, "select count(*)::text from public.need_reference_images")));
            }
            c.rollback();
            result = new Snapshot(version, history, HexFormat.of().formatHex(business.digest()));
        }
        // Validate all applied rows with the actual lineage; V051 is intentionally
        // excluded as above-target for baseline inspection, not a validation override.
        flyway(ds, result.version() == 50 ? "050" : null).validate();
        return result;
    }

    static Snapshot apply(DataSource ds, String db, String expectedSnapshot) throws Exception {
        var before = inspect(ds, db);
        check(before.version() == 50 && before.digest().equals(expectedSnapshot));
        var flyway = flyway(ds);
        MigrationInfo[] pending = flyway.info().pending();
        check(pending.length == 1 && pending[0].getVersion().compareTo(org.flywaydb.core.api.MigrationVersion.fromVersion("051")) == 0
            && (SCRIPT.equals(pending[0].getScript()) || ("future/" + SCRIPT).equals(pending[0].getScript())));
        verifyTarget(ds, db);
        // Flyway preserves validate-on-migrate and manages the transaction/locking itself.
        // Main bounds conflicting DDL via private per-connection PostgreSQL options.
        check(flyway.migrate().migrationsExecuted == 1);
        flyway.validate();
        check(flyway.info().pending().length == 0);
        var after = inspect(ds, db);
        check(after.version() == 51 && after.history().equals(before.history())
            && after.business().equals(before.business()));
        return after;
    }

    record Snapshot(int version, String history, String business) {
        String digest() throws Exception { return NeedV051OfflineMigration.digest(version + ":" + history + ":" + business); }
    }
}
