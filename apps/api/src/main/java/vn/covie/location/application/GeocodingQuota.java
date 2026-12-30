package vn.covie.location.application;
import java.util.List;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import vn.covie.auth.security.CurrentActorProvider;
import vn.covie.ratelimit.RateLimitFingerprintService;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

/** Spend each attempt before outbound I/O. No queries or coordinates in Redis.
 * A dedicated free key and zero paid overage are still required at the provider.
 * Rolling 24-hour caps leave headroom even at differing provider day boundaries. */
@Component
public class GeocodingQuota {
    private final StringRedisTemplate redis;
    private final CurrentActorProvider actors;
    private final RateLimitFingerprintService fingerprints;
    private static final DefaultRedisScript<Long> ADMIT = new DefaultRedisScript<>("""
        local total = tonumber(redis.call('GET',KEYS[1]) or '0')
        local user = tonumber(redis.call('GET',KEYS[2]) or '0')
        if total >= 1000 or user >= 20 or redis.call('EXISTS',KEYS[3]) == 1 then return 0 end
        if redis.call('INCR',KEYS[1]) == 1 then redis.call('EXPIRE',KEYS[1],86400) end
        if redis.call('INCR',KEYS[2]) == 1 then redis.call('EXPIRE',KEYS[2],86400) end
        redis.call('SET',KEYS[3],'1','EX',1)
        return 1
        """,Long.class);
    public GeocodingQuota(StringRedisTemplate redis, CurrentActorProvider actors, RateLimitFingerprintService fingerprints) {
        this.redis=redis; this.actors=actors; this.fingerprints=fingerprints;
    }
    public void admit() {
        var actor=actors.currentActor();
        Long allowed;
        try {
            String user=fingerprints.opaqueCredential("geocoding:"+actor.userId());
            allowed=redis.execute(ADMIT,List.of("covie:geo:{quota}:global","covie:geo:{quota}:user:"+user,"covie:geo:{quota}:second"));
        } catch (RuntimeException failure) {
            throw new ApiException(ErrorCode.INTERNAL_ERROR,HttpStatus.SERVICE_UNAVAILABLE,"Không thể tra cứu địa chỉ. Vui lòng nhập địa chỉ thủ công.");
        }
        if (allowed == null) throw new ApiException(ErrorCode.INTERNAL_ERROR,HttpStatus.SERVICE_UNAVAILABLE,"Không thể tra cứu địa chỉ. Vui lòng nhập địa chỉ thủ công.");
        if (allowed != 1L) throw new ApiException(ErrorCode.RATE_LIMIT_EXCEEDED,HttpStatus.TOO_MANY_REQUESTS,"Đã đạt giới hạn tra cứu địa chỉ. Vui lòng nhập địa chỉ hoặc thử lại sau.");
    }
}
