package vn.covie.ops;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class JobFailureEmailTest {
    final ObjectMapper json = new ObjectMapper();
    final JobFailureEmail mail = new JobFailureEmail(new SimpleMeterRegistry(), json, "a".repeat(32),
            "placeholder", "ops@example.invalid");

    @Test void summaryContainsOnlyOperationalFields() throws Exception {
        var body = json.readTree(mail.payload(7));
        assertEquals(4, body.size());
        assertEquals("ops@example.invalid", body.get("to").asText());
        assertTrue(body.get("text").asText().contains("7"));
        assertFalse(body.toString().contains("placeholder"));
    }

    @Test void distinguishesAcceptedFromBouncesAndErrors() throws Exception {
        for (String field : new String[]{"queued", "delivered", "permanent_bounces", "suppressed_recipients"}) {
            var response = json.createObjectNode().put("success", true);
            response.putObject("result").putArray(field).add("ops@example.invalid");
            assertEquals(field.equals("queued") || field.equals("delivered"), mail.accepted(response));
            assertFalse(mail.accepted(response.put("success", false)));
        }
    }

    @Test void rejectsMultipleRecipients() {
        assertThrows(IllegalArgumentException.class, () -> new JobFailureEmail(new SimpleMeterRegistry(),
                json, "a".repeat(32), "placeholder", "one@example.invalid,two@example.invalid"));
    }
}
