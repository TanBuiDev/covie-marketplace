package vn.covie.notifications.api;

import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import vn.covie.auth.security.CurrentActorProvider;
import vn.covie.notifications.application.*;
import vn.covie.shared.web.*;

@RestController
@RequestMapping("/api/v1/me/push")
public class PushController {
    private final CurrentActorProvider actors;
    private final JdbcTemplate db;
    private final WebPushSender sender;

    private final StringRedisTemplate redis;

    public PushController(CurrentActorProvider actors, JdbcTemplate db, WebPushSender sender, StringRedisTemplate redis) {
        this.redis = redis;
        this.actors = actors;
        this.db = db;
        this.sender = sender;
    }

    public record Settings(String publicKey, boolean subscribed, Set<PushCategory> muted) {}
    public record Subscription(String endpoint) {}
    public record Preferences(Set<PushCategory> muted) {}
    public record Alert(UUID id, PushCategory category) {}

    @GetMapping
    public Settings settings() {
        var actor = actors.currentActor();
        boolean enabled = Boolean.TRUE.equals(db.queryForObject("""
                select exists(select from push_devices d join auth_sessions s on s.id=d.session_id
                where s.id=? and s.user_id=? and s.revoked_at is null and s.expires_at>now())
                """, Boolean.class, actor.sessionId(), actor.userId()));
        return new Settings(sender.publicKey(), enabled, new HashSet<>(db.query(
                "select category from push_muted where user_id=?",
                (r,i) -> PushCategory.valueOf(r.getString(1)), actor.userId())));
    }

    @PutMapping("/preferences")
    @Transactional
    public Settings preferences(@RequestBody Preferences prefs) {
        var user = actors.currentActor().userId();
        if (prefs.muted == null || prefs.muted.stream().anyMatch(Objects::isNull))
            throw new ApiException(ErrorCode.VALIDATION_FAILED,HttpStatus.BAD_REQUEST,"Thiếu loại thông báo.");
        db.queryForObject("select id from users where id=? for no key update",UUID.class,user);
        db.update("delete from push_muted where user_id=?",user);
        for (var category : prefs.muted) {
            db.update("insert into push_muted(user_id,category) values (?,?)",user,category.name());
            db.update("delete from push_jobs j using auth_sessions s where s.id=j.session_id and s.user_id=? and j.category=?",
                    user,category.name());
        }
        return settings();
    }

    @PutMapping("/device")
    @Transactional
    public Settings register(@RequestBody Subscription subscription) {
        var a = actors.currentActor();
        if (sender.publicKey() == null || !WebPushSender.supported(subscription.endpoint))
            throw new ApiException(ErrorCode.VALIDATION_FAILED,HttpStatus.UNPROCESSABLE_ENTITY,
                    "Dịch vụ thông báo của trình duyệt này chưa được hỗ trợ.");
        db.update("delete from push_devices where session_id=? or endpoint=?",a.sessionId(),subscription.endpoint);
        db.update("""
                insert into push_devices(session_id,endpoint) select id,? from auth_sessions
                where id=? and user_id=? and revoked_at is null and expires_at>now()
                """,subscription.endpoint,a.sessionId(),a.userId());
        return settings();
    }

    @DeleteMapping("/device")
    public Settings remove() {
        db.update("delete from push_devices where session_id=?", actors.currentActor().sessionId());
        return settings();
    }

    @PostMapping("/test")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void testDevice() {
        var a = actors.currentActor();
        var endpoint = db.query("""
                select d.endpoint from push_devices d join auth_sessions s on s.id=d.session_id
                where s.id=? and s.user_id=? and s.revoked_at is null and s.expires_at>now()
                """,(r,i) -> r.getString(1), a.sessionId(), a.userId()).stream().findFirst();
        if (endpoint.isEmpty() || sender.publicKey()==null) throw new ApiException(ErrorCode.VALIDATION_FAILED,
                HttpStatus.UNPROCESSABLE_ENTITY, "Hãy bật thông báo trên thiết bị này trước.");
        if (!Boolean.TRUE.equals(redis.opsForValue().setIfAbsent("covie:push:test:"+a.userId(),"1",
                java.time.Duration.ofSeconds(30)))) throw new ApiException(ErrorCode.RATE_LIMIT_EXCEEDED,
                HttpStatus.TOO_MANY_REQUESTS,"Vui lòng chờ 30 giây trước khi gửi thử lại.");
        int status;
        try {
            status=sender.send(endpoint.get());
        } catch (Exception ex) {
            if (ex instanceof InterruptedException) Thread.currentThread().interrupt();
            status=503;
        }
        if (status==404 || status==410) {
            db.update("delete from push_devices where session_id=? and endpoint=?",a.sessionId(),endpoint.get());
            throw new ApiException(ErrorCode.VALIDATION_FAILED,HttpStatus.GONE,
                    "Đăng ký đã hết hạn. Tải lại trang và bật thông báo lại.");
        }
        if (status<200 || status>=300) throw new ApiException(ErrorCode.INTERNAL_ERROR,HttpStatus.BAD_GATEWAY,
                "Dịch vụ thông báo chưa nhận được yêu cầu. Hãy thử lại sau.");
    }

    @GetMapping("/latest")
    public List<Alert> latest() {
        var a = actors.currentActor();
        return db.query("""
                select j.notification_id,j.category from push_jobs j join notifications n on n.id=j.notification_id
                join auth_sessions s on s.id=j.session_id and s.user_id=n.user_id
                where s.id=? and s.user_id=? and s.revoked_at is null and s.expires_at>now()
                  and j.attempts>0 and j.expires>now() and n.read_at is null
                  and not exists(select from push_muted where user_id=s.user_id and category=j.category)
                order by n.created_at desc,n.id desc limit 1
                """,(r,i) -> new Alert(r.getObject(1,UUID.class),PushCategory.valueOf(r.getString(2))),
                a.sessionId(),a.userId());
    }
}
