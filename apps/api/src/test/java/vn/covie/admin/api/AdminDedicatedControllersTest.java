package vn.covie.admin.api;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

class AdminDedicatedControllersTest {

    @Test
    void adminNeedControllerHasCorrectContract() {
        assertThat(AdminNeedController.class.isAnnotationPresent(RestController.class)).isTrue();
        RequestMapping mapping = AdminNeedController.class.getAnnotation(RequestMapping.class);
        assertThat(mapping).isNotNull();
        assertThat(mapping.value()).contains("/api/v1/admin/need-requests");

        boolean hasList = false;
        boolean hasDetail = false;
        for (var method : AdminNeedController.class.getDeclaredMethods()) {
            if (method.isAnnotationPresent(GetMapping.class)) {
                GetMapping get = method.getAnnotation(GetMapping.class);
                if (get.value().length == 0 || get.value()[0].isEmpty()) hasList = true;
                if (get.value().length > 0 && get.value()[0].equals("/{id}")) hasDetail = true;
            }
        }
        assertThat(hasList).isTrue();
        assertThat(hasDetail).isTrue();
    }

    @Test
    void adminShopControllerHasCorrectContract() {
        assertThat(AdminShopController.class.isAnnotationPresent(RestController.class)).isTrue();
        RequestMapping mapping = AdminShopController.class.getAnnotation(RequestMapping.class);
        assertThat(mapping).isNotNull();
        assertThat(mapping.value()).contains("/api/v1/admin/shops");

        boolean hasList = false;
        boolean hasDetail = false;
        for (var method : AdminShopController.class.getDeclaredMethods()) {
            if (method.isAnnotationPresent(GetMapping.class)) {
                GetMapping get = method.getAnnotation(GetMapping.class);
                if (get.value().length == 0 || get.value()[0].isEmpty()) hasList = true;
                if (get.value().length > 0 && get.value()[0].equals("/{id}")) hasDetail = true;
            }
        }
        assertThat(hasList).isTrue();
        assertThat(hasDetail).isTrue();
    }

    @Test
    void adminLocationAreaControllerHasCorrectContract() {
        assertThat(AdminLocationAreaController.class.isAnnotationPresent(RestController.class)).isTrue();
        RequestMapping mapping = AdminLocationAreaController.class.getAnnotation(RequestMapping.class);
        assertThat(mapping).isNotNull();
        assertThat(mapping.value()).contains("/api/v1/admin/location-areas");

        boolean hasList = false;
        boolean hasCreate = false;
        boolean hasUpdate = false;
        for (var method : AdminLocationAreaController.class.getDeclaredMethods()) {
            if (method.isAnnotationPresent(GetMapping.class)) hasList = true;
            if (method.isAnnotationPresent(PostMapping.class)) hasCreate = true;
            if (method.isAnnotationPresent(PutMapping.class)) hasUpdate = true;
        }
        assertThat(hasList).isTrue();
        assertThat(hasCreate).isTrue();
        assertThat(hasUpdate).isTrue();
    }
}
