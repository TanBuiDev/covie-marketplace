package vn.covie.checkout.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.utility.DockerImageName;
import vn.covie.auth.security.CurrentActorProvider;
import vn.covie.checkout.api.CheckoutDraftController.Draft;
import vn.covie.checkout.api.CheckoutDraftController.Group;
import vn.covie.checkout.model.FulfillmentMethod;
import vn.covie.shared.commerce.PaymentMethod;
import vn.covie.shared.security.CurrentActor;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

class CheckoutDraftServiceIntegrationTest {
    @Test void expiryOwnershipRevisionAndAtomicCasOnIsolatedRedis() throws Exception {
        try (var container = new GenericContainer<>(DockerImageName.parse("redis:8-alpine")).withExposedPorts(6379)) {
            container.start();
            var factory = new LettuceConnectionFactory(container.getHost(), container.getMappedPort(6379));
            factory.afterPropertiesSet(); factory.start();
            try {
                var redis = new StringRedisTemplate(factory);
                var actors = mock(CurrentActorProvider.class);
                var mapper = new ObjectMapper().findAndRegisterModules();
                var service = new CheckoutDraftService(actors, redis, mapper);
                UUID buyer = UUID.randomUUID(), other = UUID.randomUUID(), id = UUID.randomUUID();
                String key = "covie:checkout-draft:v1:{" + buyer + "}:" + id;
                when(actors.currentActor()).thenReturn(actor(buyer));
                var line = UUID.randomUUID();
                var group = new Group(UUID.randomUUID(), List.of(line), "QA-ONLY", FulfillmentMethod.PICKUP,
                        PaymentMethod.COD, null, "fixture note", null);
                var draft = new Draft(UUID.randomUUID(), List.of(group), null);
                assertThat(service.get(buyer,id).revision()).isNull();
                var first = service.save(buyer,id,null,draft);
                assertThat(first.revision()).isNotNull();
                assertThat(service.get(buyer,id).draft()).isEqualTo(draft);
                assertThat(redis.getExpire(key)).isBetween(43190L, 43200L);
                String stored = redis.opsForValue().get(key);
                assertThat(stored).doesNotContain("checkoutToken","shippingFee","recipientName","phone","addressText");
                assertThatThrownBy(() -> service.save(buyer,id,null,draft))
                        .isInstanceOfSatisfying(ApiException.class, ex -> assertThat(ex.code()).isEqualTo(ErrorCode.RESOURCE_VERSION_CONFLICT));
                assertThatThrownBy(() -> service.save(buyer,id,first.revision(),new Draft(null,List.of(group,group),null)))
                        .isInstanceOfSatisfying(ApiException.class, ex -> assertThat(ex.code()).isEqualTo(ErrorCode.VALIDATION_FAILED));
                // Same opaque tab handle cannot be used to see or mutate another account's draft.
                when(actors.currentActor()).thenReturn(actor(other));
                assertThat(service.get(other,id).draft()).isNull();
                assertThatThrownBy(() -> service.get(buyer,id))
                        .isInstanceOfSatisfying(ApiException.class, ex -> assertThat(ex.code()).isEqualTo(ErrorCode.ACCESS_DENIED));
                assertThatThrownBy(() -> service.save(buyer,id,first.revision(),draft))
                        .isInstanceOfSatisfying(ApiException.class, ex -> assertThat(ex.code()).isEqualTo(ErrorCode.ACCESS_DENIED));
                when(actors.currentActor()).thenReturn(actor(buyer));
                assertThat(service.get(buyer,id)).isEqualTo(first);
                // Redis Lua CAS, not merely a client-side revision check.
                var start = new CountDownLatch(1);
                try (var pool = Executors.newFixedThreadPool(2)) {
                    var write = (java.util.concurrent.Callable<Boolean>) () -> {
                        start.await();
                        try { service.save(buyer,id,first.revision(),draft); return true; }
                        catch (ApiException ex) { assertThat(ex.code()).isEqualTo(ErrorCode.RESOURCE_VERSION_CONFLICT); return false; }
                    };
                    var a = pool.submit(write); var b = pool.submit(write); start.countDown();
                    assertThat(List.of(a.get(5, TimeUnit.SECONDS),b.get(5, TimeUnit.SECONDS))).containsExactlyInAnyOrder(true,false);
                }
                var latest = service.get(buyer,id);
                assertThat(latest.revision()).isNotEqualTo(first.revision());
                redis.expire(key, Duration.ZERO);
                assertThat(service.get(buyer,id).draft()).isNull();
                assertThatThrownBy(() -> service.save(buyer,id,latest.revision(),draft))
                        .isInstanceOfSatisfying(ApiException.class, ex -> assertThat(ex.code()).isEqualTo(ErrorCode.RESOURCE_VERSION_CONFLICT));
                var afterExpiry = service.save(buyer,id,null,draft);
                assertThat(afterExpiry.revision()).isNotEqualTo(latest.revision());
                assertThatThrownBy(() -> service.delete(buyer,id,latest.revision()))
                        .isInstanceOfSatisfying(ApiException.class, ex -> assertThat(ex.code()).isEqualTo(ErrorCode.RESOURCE_VERSION_CONFLICT));
                service.delete(buyer,id,afterExpiry.revision());
                assertThat(service.get(buyer,id).draft()).isNull();
                // A buyer cannot grow Redis indefinitely by creating opaque draft handles.
                var extra = new java.util.ArrayList<UUID>();
                for (int i=0; i<CheckoutDraftService.MAX_ACTIVE_DRAFTS; i++) {
                    UUID next = UUID.randomUUID(); extra.add(next); service.save(buyer,next,null,draft);
                }
                assertThatThrownBy(() -> service.save(buyer,UUID.randomUUID(),null,draft))
                        .isInstanceOfSatisfying(ApiException.class, ex -> assertThat(ex.status().value()).isEqualTo(429));
                UUID removable = extra.getFirst();
                service.delete(buyer,removable,service.get(buyer,removable).revision());
                service.save(buyer,UUID.randomUUID(),null,draft);
                // WRONGTYPE simulates Redis failure; no payload or note is returned.
                redis.opsForList().leftPush(key, "private-fixture-value");
                assertThatThrownBy(() -> service.get(buyer,id))
                        .isInstanceOfSatisfying(ApiException.class, ex -> {
                            assertThat(ex.status().value()).isEqualTo(503);
                            assertThat(ex.getMessage()).doesNotContain("private-fixture-value");
                        });
            } finally { factory.destroy(); }
        }
    }

    private static CurrentActor actor(UUID id) { return new CurrentActor(id, Set.of(), UUID.randomUUID()); }
}
