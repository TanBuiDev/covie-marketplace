package vn.covie.billing.application;

import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import vn.covie.billing.payos.PayosGateway;
import vn.covie.settings.application.SystemSettingRegistry;

/** Only an explicit GLOBAL boolean false unlocks new seller payOS links.
 * Independent deployment gates never change through Admin. Existing settlement
 * and lookup paths deliberately do not depend on this policy. */
@Service
public class BillingPaymentPolicy {
    private final JdbcTemplate jdbc;
    private final PayosGateway gateway;

    public BillingPaymentPolicy(JdbcTemplate jdbc, PayosGateway gateway) {
        this.jdbc = jdbc;
        this.gateway = gateway;
    }

    public record State(boolean paymentLocked, boolean paymentProviderReady) {
        public boolean paymentEnabled() { return !paymentLocked && paymentProviderReady; }
    }

    public State state() { return read(false); }

    /** Caller holds a short transaction; concurrent admin UPDATE waits for admissions
     * holding this row, including the final bounded call to the provider. */
    State admission() { return read(true); }

    private State read(boolean lock) {
        // Use the exact settings row modified by the audited Admin API. No cache:
        // deleted/missing, malformed or non-boolean values can never open checkout.
        String sql = """
            select value_type='BOOLEAN' and value_json='false'::jsonb
            from system_settings where setting_key=? and scope_type='GLOBAL'
            """ + (lock ? " for share" : "");
        List<Boolean> rows = jdbc.queryForList(sql, Boolean.class, SystemSettingRegistry.BILLING_PAYMENT_LOCK);
        return new State(rows.size() != 1 || !Boolean.TRUE.equals(rows.getFirst()), gateway.isEnabled());
    }
}
