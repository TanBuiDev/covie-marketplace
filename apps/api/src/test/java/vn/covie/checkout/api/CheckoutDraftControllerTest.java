package vn.covie.checkout.api;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.validation.beanvalidation.LocalValidatorFactoryBean;
import vn.covie.checkout.application.CheckoutDraftService;
import vn.covie.shared.web.GlobalExceptionHandler;

class CheckoutDraftControllerTest {
    private MockMvc mvc;
    private CheckoutDraftService service;
    private final String path = "/api/v1/me/checkout-drafts/" + UUID.randomUUID();
    private final UUID owner = UUID.randomUUID();

    @BeforeEach void setUp() {
        service = mock(CheckoutDraftService.class);
        var validator = new LocalValidatorFactoryBean();
        validator.afterPropertiesSet();
        mvc = MockMvcBuilders.standaloneSetup(new CheckoutDraftController(service))
                .setControllerAdvice(new GlobalExceptionHandler(new vn.covie.ops.ApiErrorMetrics(new io.micrometer.core.instrument.simple.SimpleMeterRegistry())))
                .setValidator(validator).build();
    }

    @Test void getRequiresOwnerAssertionAndNoStore() throws Exception {
        mvc.perform(get(path)).andExpect(status().isBadRequest());
        when(service.get(any(),any())).thenReturn(new CheckoutDraftController.Snapshot(null,null));
        mvc.perform(get(path).header("X-Checkout-Draft-Owner",owner))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"));
    }

    @Test void nestedNoteLimitAndEnums() throws Exception {
        String json = """
                {"draft":{"groups":[{"cartId":"%s","cartItemIds":["%s"],"buyerNote":"%s"}]}}
                """.formatted(UUID.randomUUID(), UUID.randomUUID(), "a".repeat(501));
        mvc.perform(put(path).header("X-Checkout-Draft-Owner",owner).contentType(MediaType.APPLICATION_JSON).content(json))
                .andExpect(status().isUnprocessableEntity());
        String invalid = """
                {"draft":{"groups":[{"cartId":"%s","cartItemIds":["%s"],"paymentMethod":"PAID"}]}}
                """.formatted(UUID.randomUUID(), UUID.randomUUID());
        mvc.perform(put(path).header("X-Checkout-Draft-Owner",owner).contentType(MediaType.APPLICATION_JSON).content(invalid))
                .andExpect(status().isBadRequest());
    }
}
