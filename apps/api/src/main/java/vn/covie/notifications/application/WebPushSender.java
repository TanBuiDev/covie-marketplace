package vn.covie.notifications.application;

import com.nimbusds.jose.*;
import com.nimbusds.jose.crypto.ECDSASigner;
import com.nimbusds.jose.jwk.ECKey;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.net.URI;
import java.net.http.*;
import java.nio.file.*;
import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class WebPushSender {
    private final ECKey key;
    private final String subject;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4))
            .followRedirects(HttpClient.Redirect.NEVER).build();

    public WebPushSender(@Value("${covie.push.key-file:}") String path,
            @Value("${covie.push.subject:}") String subject) {
        this.subject = subject;
        try {
            key = !path.isBlank() && !subject.isBlank() && Files.isRegularFile(Path.of(path))
                    ? ECKey.parse(Files.readString(Path.of(path))) : null;
            if (key != null && (!key.isPrivate() || !com.nimbusds.jose.jwk.Curve.P_256.equals(key.getCurve())))
                throw new IllegalArgumentException();
        } catch (Exception ex) {
            throw new IllegalStateException("Invalid VAPID configuration");
        }
    }

    public String publicKey() {
        if (key == null) return null;
        byte[] bytes = new byte[65];
        bytes[0] = 4;
        System.arraycopy(key.getX().decode(), 0, bytes, 1, 32);
        System.arraycopy(key.getY().decode(), 0, bytes, 33, 32);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    // Subscription URLs are untrusted. Only contact known push services, never redirect.
    public static boolean supported(String endpoint) {
        if (endpoint == null || endpoint.length() > 2048) return false;
        try {
            URI u = URI.create(endpoint);
            String host = u.getHost();
            return "https".equals(u.getScheme()) && u.getPort() == -1 && host != null
                    && u.getRawUserInfo() == null && host.equals(u.getRawAuthority())
                    && u.getRawFragment() == null && u.getRawPath().length() > 1
                    && (Set.of("fcm.googleapis.com","updates.push.services.mozilla.com","web.push.apple.com",
                            "push.services.mozilla.com").contains(host)
                        || host.endsWith(".notify.windows.com") || host.endsWith(".push.apple.com"));
        } catch (IllegalArgumentException ex) {
            return false;
        }
    }

    // Payloadless Web Push. The worker retrieves the category using the active CoVie session.
    public int send(String endpoint) throws Exception {
        if (!supported(endpoint)) return 410;
        URI uri = URI.create(endpoint);
        var claims = new JWTClaimsSet.Builder().subject(subject).audience("https://" + uri.getHost())
                .expirationTime(Date.from(Instant.now().plusSeconds(3600))).build();
        var token = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.ES256).type(JOSEObjectType.JWT).build(), claims);
        token.sign(new ECDSASigner(key));
        var request = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(6))
                .header("TTL","900").header("Urgency","high")
                .header("Authorization","vapid t=" + token.serialize() + ", k=" + publicKey())
                .POST(HttpRequest.BodyPublishers.noBody()).build();
        return http.send(request,HttpResponse.BodyHandlers.discarding()).statusCode();
    }
}
