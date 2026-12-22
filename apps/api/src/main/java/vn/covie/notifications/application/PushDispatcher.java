package vn.covie.notifications.application;

import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class PushDispatcher {
    private final JdbcTemplate db;
    private final WebPushSender sender;

    public PushDispatcher(JdbcTemplate db, WebPushSender sender) {
        this.db = db;
        this.sender = sender;
    }

    private record Job(UUID session, UUID notification, String endpoint, int attempt) {}

    private final java.util.concurrent.atomic.AtomicBoolean running = new java.util.concurrent.atomic.AtomicBoolean();

    @Scheduled(fixedDelay = 4000, initialDelay = 15000)
    public void tick() {
        if (sender.publicKey() == null || !running.compareAndSet(false, true)) return;
        Thread.startVirtualThread(() -> {
            try { dispatch(); }
            finally { running.set(false); }
        });
    }

    public void dispatch() {
        if (sender.publicKey() == null) return;
        // Lease one row at a time. No database transaction is held during network I/O.
        for (int i=0; i<30; i++) {
            var jobs = db.query("""
                    with candidate as (
                        select j.session_id,j.notification_id,d.endpoint
                        from push_jobs j join push_devices d using(session_id)
                        join auth_sessions s on s.id=j.session_id
                        join notifications n on n.id=j.notification_id and n.user_id=s.user_id
                        where j.due<=now() and j.expires>now() and j.attempts<5
                          and s.revoked_at is null and s.expires_at>now() and n.read_at is null
                          and not exists(select from push_muted where user_id=s.user_id and category=j.category)
                        order by j.due limit 1 for update of j skip locked
                    )
                    update push_jobs j set attempts=j.attempts+1,due=now()+interval '1 minute'
                    from candidate c where j.session_id=c.session_id and j.notification_id=c.notification_id
                    returning j.session_id,j.notification_id,c.endpoint,j.attempts
                    """,(r,n) -> new Job(r.getObject(1,UUID.class),r.getObject(2,UUID.class),r.getString(3),r.getInt(4)));
            if (jobs.isEmpty()) return;
            var job=jobs.getFirst();
            int status;
            try {
                status=sender.send(job.endpoint);
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                return;
            } catch (Exception ex) {
                status=503;
            }
            if (status==404 || status==410) {
                db.update("delete from push_devices where session_id=? and endpoint=?", job.session,job.endpoint);
            } else if ((status>=500 || status==429 || status==408) && job.attempt<5) {
                db.update("update push_jobs set due=now()+? * interval '1 second' where session_id=? and notification_id=?",
                        10 << job.attempt,job.session,job.notification);
            } else {
                db.update("update push_jobs set due=null where session_id=? and notification_id=?",job.session,job.notification);
            }
        }
    }

    @Scheduled(fixedDelay=600000,initialDelay=30000)
    public void cleanup() {
        db.update("delete from push_jobs where expires<=now()");
        db.update("delete from push_devices d using auth_sessions s where d.session_id=s.id and (s.revoked_at is not null or s.expires_at<=now())");
    }
}
