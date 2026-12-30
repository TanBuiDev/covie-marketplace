package vn.covie.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.boot.context.properties.bind.Bindable;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.io.ClassPathResource;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class CatalogMediaRateLimitConfigurationTest {
    @Test void productionAndExternalDemoPolicyBindSameMediaBudgetWithoutReplacingDiscovery() throws Exception {
        for(boolean prod : new boolean[]{false,true}) {
            var env=new StandardEnvironment();
            var loader=new YamlPropertySourceLoader();
            loader.load("base",new ClassPathResource("application.yml")).forEach(env.getPropertySources()::addLast);
            if(prod) {
                loader.load("prod",new ClassPathResource("application-prod.yml")).forEach(env.getPropertySources()::addFirst);
            } else {
                // Simulate Altare's external demo profile overriding its public discovery
                // policy, without the new key. Boot binds the separate base media map entry.
                env.getPropertySources().addFirst(new MapPropertySource("external-demo",Map.of(
                    "covie.rate-limit.enabled","true",
                    "covie.rate-limit.policies.PUBLIC_DISCOVERY.capacity","120",
                    "covie.rate-limit.policies.PUBLIC_DISCOVERY.refill-tokens","120",
                    "covie.rate-limit.policies.PUBLIC_DISCOVERY.refill-period","1m",
                    "covie.rate-limit.policies.PUBLIC_DISCOVERY.fail-closed","false")));
            }
            var cfg=Binder.get(env).bind("covie.rate-limit",Bindable.of(RateLimitProperties.class)).get();
            assertThat(cfg.enabled()).isTrue();
            assertThat(cfg.policies().get(RateLimitGroup.PUBLIC_DISCOVERY))
                .isEqualTo(new RateLimitPolicy(120,120,Duration.ofMinutes(1),false));
            assertThat(cfg.policies().get(RateLimitGroup.PUBLIC_CATALOG_MEDIA_READ))
                .isEqualTo(new RateLimitPolicy(240,240,Duration.ofMinutes(1),false));
        }
    }

    @Test void exactPublicMediaRouteAndMethodsOnlyUseTheDedicatedIpFingerprint() throws Exception {
        var limiter=mock(RedisTokenBucketRateLimiter.class);
        var fingerprint=mock(RateLimitFingerprintService.class);
        when(limiter.enabled()).thenReturn(true);
        when(fingerprint.ip("192.0.2.42")).thenReturn("fixture-ip");
        var interceptor=new RateLimitInterceptor(limiter,fingerprint,new ClientIpResolver());
        var errors=new MockHttpServletResponse();
        String item=UUID.randomUUID().toString(),image=UUID.randomUUID().toString();
        String path="/api/v1/catalog/items/"+item+"/images/"+image;
        for(String verb:new String[]{"GET","HEAD"}) {
            var req=new MockHttpServletRequest(verb,path);req.setRemoteAddr("192.0.2.42");
            interceptor.preHandle(req,errors,new Object());
        }
        verify(limiter,times(2)).require(RateLimitGroup.PUBLIC_CATALOG_MEDIA_READ,"fixture-ip");
        for(String invalid:new String[]{path+"/extra",path+"/","/api/v1/catalog/items/not-a-uuid/images/"+image,
                "/api/v1/catalog/items/"+item+"/reviews","/api/v1/categories/tree"}) {
            var r=new MockHttpServletRequest("GET",invalid);r.setRemoteAddr("192.0.2.42");
            interceptor.preHandle(r,errors,new Object());
        }
        verify(limiter,times(5)).require(RateLimitGroup.PUBLIC_DISCOVERY,"fixture-ip");
        var post=new MockHttpServletRequest("POST",path);post.setRemoteAddr("192.0.2.42");
        interceptor.preHandle(post,errors,new Object());
        var privatePath=new MockHttpServletRequest("GET","/api/v1/merchants/"+item+"/catalog-items/"+item+"/images/"+image);
        privatePath.setRemoteAddr("192.0.2.42");interceptor.preHandle(privatePath,errors,new Object());
        var admin=new MockHttpServletRequest("GET","/api/v1/admin/catalog-items/"+item+"/images/"+image);
        admin.setRemoteAddr("192.0.2.42");interceptor.preHandle(admin,errors,new Object());
        verify(limiter).require(RateLimitGroup.ADMIN,"fixture-ip");
        verify(limiter,times(10)).enabled();
        verifyNoMoreInteractions(limiter);
    }
}
