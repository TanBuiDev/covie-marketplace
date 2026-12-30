package vn.covie.billing.application;

import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;

/** Only for the disposable Testcontainers databases with in-process/loopback PSPs. */
public final class BillingPaymentLockFixture {
    private BillingPaymentLockFixture() {}
    public static void unlock(JdbcTemplate jdbc) {
        UUID actor = UUID.fromString("00000000-0000-4000-8000-000000000772");
        jdbc.update("insert into users(id,display_name,account_status,created_at,updated_at) values (?,'Loopback PSP fixture','ACTIVE',now(),now()) on conflict (id) do nothing", actor);
        jdbc.update("""
            insert into system_settings(id,setting_key,value_type,value_json,scope_type,updated_by_user_id,created_at,updated_at)
            values (?,'billing.payment_locked','BOOLEAN','false'::jsonb,'GLOBAL',?,now(),now())
            on conflict (setting_key) where scope_type='GLOBAL' do update set value_json='false'::jsonb
            """, UUID.randomUUID(),actor);
    }
}
