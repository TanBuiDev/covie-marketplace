package vn.covie.location.application;

import static org.assertj.core.api.Assertions.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;
import org.springframework.http.HttpStatus;

class GeoapifyGeocodingTest {
    private static final String KEY="fixture-key-only";
    private static ReverseGeocodingService local(HttpServer server, boolean approved, String key, Runnable quota) {
        String base="http://localhost:"+server.getAddress().getPort();
        return new ReverseGeocodingService("", "", approved,key,"CoVie-test",new ObjectMapper(),true,
            URI.create(base+"/reverse"),URI.create(base+"/search"),quota);
    }

    @Test void noProviderOrPrivacyApprovalCannotSendAnyRequest() throws Exception {
        var server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        var denied=new AtomicInteger();
        server.createContext("/", ex->{denied.incrementAndGet();ex.close();}); server.start();
        try {
            for (var service: java.util.List.of(local(server,false,KEY,()->{}),local(server,true,"",()->{}),
                    new ReverseGeocodingService("https://nominatim.openstreetmap.org/reverse","https://nominatim.openstreetmap.org/search",true,"test",new ObjectMapper(),false))) {
                assertThat(service.capabilities().reverseAvailable()).isFalse();
                assertThat(service.capabilities().searchAvailable()).isFalse();
                assertThatThrownBy(()->service.reverse(10.8,106.7)).isInstanceOfSatisfying(ApiException.class,
                    ex->assertThat(ex.status().value()).isEqualTo(503));
                assertThatThrownBy(()->service.search("public building")).isInstanceOfSatisfying(ApiException.class,
                    ex->assertThat(ex.status().value()).isEqualTo(503));
            }
            assertThat(denied).hasValue(0);
        } finally {server.stop(0);}
    }

    @Test void geoapifyExplicitSearchAndReverseUseOnlyRequiredFieldsAndReturnAttribution() throws Exception {
        var server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        var count=new AtomicInteger();var debited=new AtomicInteger();
        server.createContext("/reverse",ex->{
            count.incrementAndGet();
            assertThat(ex.getRequestURI().getQuery()).isEqualTo("format=json&lang=vi&limit=1&lat=10.8&lon=106.7&apiKey="+KEY);
            send(ex,200,"{\"results\": [{\"formatted\": \"Public square\", \"lat\": 10.8, \"lon\": 106.7, \"country_code\": \"vn\", \"datasource\": {\"sourcename\": \"openstreetmap\", \"attribution\": \"© OpenStreetMap contributors\", \"license\": \"Open Database License\", \"url\": \"https://www.openstreetmap.org/copyright\"}}]}");
        });
        server.createContext("/search",ex->{
            count.incrementAndGet();
            assertThat(ex.getRequestURI().getQuery()).contains("format=json","filter=countrycode:vn","lang=vi","limit=5", "text=Street+A","apiKey="+KEY);
            send(ex,200,"{\"results\": [{\"formatted\": \"Vietnam street\", \"lat\": 10.8, \"lon\": 106.7, \"country_code\": \"vn\", \"datasource\": {\"sourcename\": \"openstreetmap\", \"attribution\": \"© OpenStreetMap contributors\", \"license\": \"Open Database License\", \"url\": \"https://www.openstreetmap.org/copyright\"}}, {\"formatted\": \"Invalid\", \"lat\": 999, \"lon\": 1, \"country_code\": \"vn\", \"datasource\": {\"sourcename\": \"openstreetmap\", \"attribution\": \"© OpenStreetMap contributors\", \"license\": \"Open Database License\", \"url\": \"https://www.openstreetmap.org/copyright\"}}, {\"formatted\": \"Other country\", \"lat\": 10.8, \"lon\": 106.7, \"country_code\": \"us\", \"datasource\": {\"sourcename\": \"openstreetmap\", \"attribution\": \"© OpenStreetMap contributors\", \"license\": \"Open Database License\", \"url\": \"https://www.openstreetmap.org/copyright\"}}, {\"formatted\": \"Unknown source\", \"lat\": 10.8, \"lon\": 106.7, \"country_code\": \"vn\"}, {\"formatted\": \"Other licensed\", \"lat\": 10.8, \"lon\": 106.7, \"country_code\": \"vn\", \"datasource\": {\"sourcename\": \"unknown\"}}]}");
        });
        server.start();
        try {
            var reverse=local(server,true,KEY,debited::incrementAndGet);
            assertThat(reverse.capabilities().reverseAvailable()).isTrue();
            assertThat(reverse.capabilities().searchAvailable()).isTrue();
            var found=reverse.reverse(10.8,106.7);
            assertThat(found.addressText()).isEqualTo("Public square");
            assertThat(found.attributionUrl()).isEqualTo("https://www.geoapify.com/");
            assertThat(found.dataAttributionUrl()).isEqualTo("https://www.openstreetmap.org/copyright");
            assertThatThrownBy(()->reverse.search("Street A")).isInstanceOfSatisfying(ApiException.class,
                ex->assertThat(ex.status().value()).isEqualTo(429));
            var search=local(server,true,KEY,debited::incrementAndGet);
            assertThat(search.search("Street A").results()).singleElement().satisfies(x->{
                assertThat(x.addressText()).isEqualTo("Vietnam street");
                assertThat(x.latitude()).isEqualTo(10.8);
            });
            assertThat(count).hasValue(2);assertThat(debited).hasValue(2);
        } finally {server.stop(0);}
    }

    @Test void noResultInvalidRequestQuotaAndProviderFailureDoNotLeakInputsOrSecret() throws Exception {
        var server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        var count=new AtomicInteger();
        server.createContext("/reverse",ex->{count.incrementAndGet();send(ex,429,"{secret:"+KEY+"}");});
        server.createContext("/search",ex->{count.incrementAndGet();send(ex,200,"{\"results\": []}");});
        server.start();
        try {
            var svc=local(server,true,KEY,()->{});
            assertThatThrownBy(()->svc.search("  ")).isInstanceOfSatisfying(ApiException.class,ex->assertThat(ex.status().value()).isEqualTo(400));
            assertThatThrownBy(()->svc.reverse(Double.NaN,106)).isInstanceOfSatisfying(ApiException.class,ex->assertThat(ex.status().value()).isEqualTo(400));
            assertThat(count).hasValue(0);
            assertThat(svc.search("Unknown public place").results()).isEmpty();
            var quota=local(server,true,KEY,()->{throw new ApiException(ErrorCode.RATE_LIMIT_EXCEEDED,HttpStatus.TOO_MANY_REQUESTS,"Quota");});
            assertThatThrownBy(()->quota.search("Another public place")).isInstanceOfSatisfying(ApiException.class,ex->assertThat(ex.status().value()).isEqualTo(429));
            assertThat(count).hasValue(1);
            var failing=local(server,true,KEY,()->{});
            assertThatThrownBy(()->failing.reverse(10.8,106.7)).isInstanceOfSatisfying(ApiException.class,
                ex->{assertThat(ex.status().value()).isEqualTo(429);assertThat(ex.getMessage()).doesNotContain(KEY,"10.8","106.7");});
            assertThat(count).hasValue(2);
        } finally {server.stop(0);}
    }
    @Test void reverseResultWithoutVerifiedSourceIsNotPresentedAsOsm() throws Exception {
        var server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/reverse",ex->send(ex,200,"{\"results\":[{\"formatted\":\"Unknown\",\"country_code\":\"vn\"}]}"));
        server.start();
        try {
            assertThatThrownBy(()->local(server,true,KEY,()->{}).reverse(10.8,106.7))
                .isInstanceOfSatisfying(ApiException.class,ex->assertThat(ex.status().value()).isEqualTo(404));
        } finally {server.stop(0);}
    }
    private static void send(com.sun.net.httpserver.HttpExchange ex,int code,String body) throws java.io.IOException {
        byte[] bytes=body.getBytes(StandardCharsets.UTF_8);
        try {ex.sendResponseHeaders(code,bytes.length);ex.getResponseBody().write(bytes);}
        finally {ex.close();}
    }
}
