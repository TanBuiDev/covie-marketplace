package vn.covie.notifications.application;

import io.micrometer.core.instrument.MeterRegistry;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import vn.covie.notifications.model.NotificationType;

@Component
@ConditionalOnProperty(name="covie.oxmail.enabled", havingValue="true")
final class OxMailDispatcher {
    private static final Map<NotificationType,String> SUBJECTS = Map.of(
        NotificationType.ORDER_NEW, "Đơn hàng mới",
        NotificationType.ORDER_CONFIRMED, "Đơn hàng đã được xác nhận",
        NotificationType.ORDER_CANCELLED, "Đơn hàng đã hủy",
        NotificationType.ORDER_FULFILLMENT_UPDATED, "Cập nhật giao hàng",
        NotificationType.ORDER_COMPLETED, "Đơn hàng đã hoàn thành",
        NotificationType.NEED_RESPONSE_RECEIVED, "Bạn có báo giá mới",
        NotificationType.BILLING_PAYMENT_RECEIVED, "Đã nhận thanh toán thuê bao",
        NotificationType.BILLING_RENEWAL_REMINDER, "Nhắc gia hạn thuê bao",
        NotificationType.BILLING_SUBSCRIPTION_EXPIRED, "Thuê bao đã hết hạn");
    private final JdbcTemplate jdbc;
    private final MeterRegistry metrics;
    private final JavaMailSenderImpl sender;
    private final String origin;
    private final String from;

    static boolean supports(NotificationType type) { return SUBJECTS.containsKey(type); }

    OxMailDispatcher(JdbcTemplate jdbc, MeterRegistry metrics,
            @Value("${covie.oxmail.host}") String host,
            @Value("${covie.oxmail.port:465}") int port,
            @Value("${covie.oxmail.username}") String username,
            @Value("${covie.oxmail.password}") String password,
            @Value("${covie.oxmail.from:}") String from,
            @Value("${COVIE_PUBLIC_URL}") String origin) {
        boolean resend = "smtp.resend.com".equalsIgnoreCase(host);
        String address = from.isEmpty() ? username : from;
        boolean validIdentity = resend
                ? "resend".equals(username) && "noreply@notify.covie.tanbui.io.vn".equals(address)
                : username.matches("[a-zA-Z0-9._+-]+@tanbui\\.io\\.vn") && username.equals(address);
        if (!validIdentity || !origin.matches("https://[a-zA-Z0-9.-]+") || password.isBlank()
                || !host.matches("[a-zA-Z0-9.-]+") || (port != 465 && port != 587)) {
            throw new IllegalArgumentException("Invalid notification SMTP configuration");
        }
        this.jdbc=jdbc;
        this.metrics=metrics;
        this.from = resend ? "CoVie <" + address + ">" : address;
        this.origin=origin;
        this.sender=configure(host,port,username,password);
    }

    static JavaMailSenderImpl configure(String host, int port, String username, String password) {
        var mail = new JavaMailSenderImpl();
        mail.setDefaultEncoding("UTF-8");
        mail.setHost(host);
        mail.setPort(port);
        mail.setUsername(username);
        mail.setPassword(password);
        var p=mail.getJavaMailProperties();
        p.setProperty("mail.smtp.auth","true");
        p.setProperty("mail.smtp.ssl.checkserveridentity","true");
        p.setProperty("mail.smtp.ssl.enable",String.valueOf(port==465));
        p.setProperty("mail.smtp.starttls.enable",String.valueOf(port==587));
        p.setProperty("mail.smtp.starttls.required",String.valueOf(port==587));
        for (String key : new String[]{"connectiontimeout","timeout","writetimeout"}) {
            p.setProperty("mail.smtp."+key,"5000");
        }
        return mail;
    }

    // Claim once before SMTP. A timeout after DATA has an ambiguous outcome, never blindly resend.
    @Scheduled(fixedDelay = 15000, initialDelay = 30000)
    void dispatch() {
        for (int n=0; n<5; n++) {
            var jobs = jdbc.query("""
                with candidate as (
                  select id from notification_deliveries where channel='EMAIL' and delivery_status='PENDING'
                  order by id limit 1 for update skip locked
                )
                update notification_deliveries d set attempted_at=now(), delivery_status='FAILED', failure_code='UNCONFIRMED'
                from candidate c, notifications n where d.id=c.id and n.id=d.notification_id
                returning d.id, n.notification_type, n.payload->>'noticeKind', (
                  select i.email_normalized from user_identities i join users u on u.id=i.user_id
                  where u.id=n.user_id and u.account_status='ACTIVE' and u.deleted_at is null
                    and i.verified_at is not null and i.verified_at<=n.created_at
                    and i.provider in ('EMAIL','GOOGLE') and i.email_normalized is not null
                    and n.created_at>now()-interval '24 hours' and (n.expires_at is null or n.expires_at>now())
                  order by (i.provider='EMAIL') desc, i.verified_at desc, i.id limit 1
                ) recipient
                """, (rs,i)->new Job(rs.getObject(1,UUID.class),NotificationType.valueOf(rs.getString(2)),
                        rs.getString(3),rs.getString(4)));
            if (jobs.isEmpty()) return;
            var job=jobs.getFirst();
            if (!supports(job.type) || !validRecipient(job.address)) {
                failed(job.id,"NO_ELIGIBLE_RECIPIENT");
                continue;
            }
            var mail = new SimpleMailMessage();
            mail.setFrom(from);
            mail.setTo(job.address);
            boolean priceChanged = job.type == NotificationType.BILLING_RENEWAL_REMINDER
                    && "PRICE_CHANGED".equals(job.noticeKind);
            String subject = priceChanged ? "Bảng giá thuê bao được cập nhật" : SUBJECTS.get(job.type);
            String body = priceChanged
                    ? "Bảng giá thuê bao đã được cập nhật. Kỳ đã thanh toán không thay đổi. CoVie không tự động thu phí"
                    : subject;
            mail.setSubject("CoVie · "+subject);
            mail.setText(body+".\n\nĐăng nhập CoVie để xem chi tiết tại "+origin+
                (job.type.name().startsWith("BILLING_") ? "/seller/billing" : "/me/notifications"));
            try {
                sender.send(mail);
            } catch (RuntimeException ex) {
                failed(job.id,"SMTP_UNCONFIRMED");
                return;
            }
            jdbc.update("update notification_deliveries set delivery_status='DELIVERED', delivered_at=now(), failure_code=null where id=?",job.id);
            metrics.counter("covie.oxmail.accepted").increment();
        }
    }

    static boolean validRecipient(String value) {
        return value!=null && value.matches("[a-zA-Z0-9._+%-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}")
                && !value.toLowerCase(java.util.Locale.ROOT).matches(".*\\.(local|test|invalid|example)$");
    }

    private void failed(UUID id,String reason) {
        jdbc.update("update notification_deliveries set failure_code=? where id=?",reason,id);
        metrics.counter("covie.oxmail.failures","reason",reason).increment();
    }

    private record Job(UUID id,NotificationType type,String noticeKind,String address) {}
}
