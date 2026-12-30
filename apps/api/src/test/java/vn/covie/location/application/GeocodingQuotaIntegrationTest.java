package vn.covie.location.application;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.time.Duration;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.utility.DockerImageName;
import vn.covie.auth.security.CurrentActorProvider;
import vn.covie.ratelimit.RateLimitFingerprintService;
import vn.covie.ratelimit.RateLimitProperties;
import vn.covie.shared.security.CurrentActor;
import vn.covie.shared.web.ApiException;

class GeocodingQuotaIntegrationTest {
    @Test void durableSharedCounterAndRateAndUserLimitFailClosed() {
        try(var container=new GenericContainer<>(DockerImageName.parse("redis:8-alpine")).withExposedPorts(6379)) {
            container.start();
            var cf=new LettuceConnectionFactory(container.getHost(),container.getMappedPort(6379));
            cf.afterPropertiesSet();cf.start();
            try {
                var redis=new StringRedisTemplate(cf);
                var actors=mock(CurrentActorProvider.class);
                var user=UUID.randomUUID();
                when(actors.currentActor()).thenReturn(new CurrentActor(user,Set.of(),UUID.randomUUID()));
                var fp=new RateLimitFingerprintService(new RateLimitProperties(true,"quota-test-key",Map.of()));
                var one=new GeocodingQuota(redis,actors,fp); var two=new GeocodingQuota(redis,actors,fp);
                String total="covie:geo:{quota}:global", second="covie:geo:{quota}:second";
                String key="covie:geo:{quota}:user:"+fp.opaqueCredential("geocoding:"+user);
                one.admit();
                denied(two,429);
                assertThat(redis.opsForValue().get(total)).isEqualTo("1");
                assertThat(redis.opsForValue().get(key)).isEqualTo("1");
                assertThat(redis.getExpire(total)).isBetween(86390L,86400L);
                redis.delete(second);
                redis.opsForValue().set(key,"19",Duration.ofHours(24));
                two.admit();
                redis.delete(second);
                denied(one,429);
                assertThat(redis.opsForValue().get(total)).isEqualTo("2");
                redis.opsForValue().set(key,"0",Duration.ofHours(24));
                redis.opsForValue().set(total,"999",Duration.ofHours(24));
                two.admit();
                redis.delete(second);
                denied(one,429);
                assertThat(redis.opsForValue().get(total)).isEqualTo("1000");
                assertThat(redis.opsForValue().get(key)).isEqualTo("1");
                var broken=mock(StringRedisTemplate.class);
                denied(new GeocodingQuota(broken,actors,fp),503);
            } finally {cf.destroy();}
        }
    }
    private static void denied(GeocodingQuota quota,int status) {
        assertThatThrownBy(quota::admit).isInstanceOfSatisfying(ApiException.class,ex->assertThat(ex.status().value()).isEqualTo(status));
    }
}
