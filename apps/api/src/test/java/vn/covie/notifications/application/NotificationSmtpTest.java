package vn.covie.notifications.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;
import java.util.Properties;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.env.SystemEnvironmentPropertySource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.test.util.ReflectionTestUtils;

class NotificationSmtpTest {
    private ApplicationContextRunner context(Map<String, String> overrides) throws Exception {
        var props = new Properties();
        try (var file = Files.newBufferedReader(Path.of("../../infra/deploy/resend.env.example"))) {
            props.load(file);
        }
        assertThat(props).doesNotContainKey("COVIE_OXMAIL_PASSWORD");
        var env = new HashMap<String, Object>();
        props.forEach((key, value) -> env.put(key.toString(), value));
        env.put("COVIE_OXMAIL_PASSWORD", "placeholder");
        env.putAll(overrides);
        return new ApplicationContextRunner().withInitializer(ctx -> {
            var sources = ctx.getEnvironment().getPropertySources();
            sources.remove("systemProperties");
            sources.remove("systemEnvironment");
            sources.addFirst(new SystemEnvironmentPropertySource("fixture", env));
        }).withBean(JdbcTemplate.class, () -> mock(JdbcTemplate.class))
          .withBean(MeterRegistry.class, SimpleMeterRegistry::new)
          .withUserConfiguration(OxMailDispatcher.class);
    }

    @Test
    void exampleDefaultsToOff() throws Exception {
        context(Map.of()).run(ctx -> assertThat(ctx).doesNotHaveBean(OxMailDispatcher.class));
    }

    @Test
    void bindsResendWithoutSchedulingOrConnecting() throws Exception {
        for (String port : new String[]{"465", "587"}) {
            context(Map.of("COVIE_OXMAIL_ENABLED","true","COVIE_OXMAIL_PORT",port)).run(ctx -> {
                var worker = ctx.getBean(OxMailDispatcher.class);
                assertThat(ReflectionTestUtils.getField(worker, "from"))
                        .isEqualTo("CoVie <noreply@notify.covie.tanbui.io.vn>");
                var sender = (JavaMailSenderImpl) ReflectionTestUtils.getField(worker,"sender");
                assertThat(sender.getHost()).isEqualTo("smtp.resend.com");
                assertThat(sender.getUsername()).isEqualTo("resend");
                assertThat(sender.getPort()).isEqualTo(Integer.parseInt(port));
                assertThat(sender.getJavaMailProperties())
                        .containsEntry("mail.smtp.auth","true")
                        .containsEntry("mail.smtp.ssl.checkserveridentity","true")
                        .containsEntry("mail.smtp.ssl.enable",String.valueOf(port.equals("465")))
                        .containsEntry("mail.smtp.starttls.enable",String.valueOf(port.equals("587")))
                        .containsEntry("mail.smtp.starttls.required",String.valueOf(port.equals("587")));
            });
        }
    }

    @Test
    void rejectsMixedIdentitiesAndUnsafeSettings() throws Exception {
        for (var invalid : Map.of("HOST","other.invalid","PORT","25","USERNAME","alerts@tanbui.io.vn",
                "FROM","noreply@notify.covie.tanbui.io.vn\r\nBcc: x@example.org","PASSWORD","").entrySet()) {
            context(Map.of("COVIE_OXMAIL_ENABLED","true","COVIE_OXMAIL_"+invalid.getKey(),invalid.getValue()))
                    .run(ctx -> assertThat(ctx.getStartupFailure()).hasRootCauseInstanceOf(IllegalArgumentException.class));
        }
    }

    @Test
    void legacyMailboxIsStillItsOwnSender() throws Exception {
        context(Map.of("COVIE_OXMAIL_ENABLED","true","COVIE_OXMAIL_HOST","smtp.example.invalid",
                "COVIE_OXMAIL_USERNAME","alerts@tanbui.io.vn","COVIE_OXMAIL_FROM",""))
                .run(ctx -> assertThat(ReflectionTestUtils.getField(ctx.getBean(OxMailDispatcher.class),"from"))
                        .isEqualTo("alerts@tanbui.io.vn"));
    }
}
