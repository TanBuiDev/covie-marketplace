package vn.covie.admin.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.covie.admin.security.AdminAccessPolicy;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

class AdminAnalyticsServiceTest {

    @Test
    void enforcesAdminAuthorizationBeforeRunningQueries() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AdminAccessPolicy access = mock(AdminAccessPolicy.class);
        AppClock clock = mock(AppClock.class);
        doThrow(new ApiException(ErrorCode.ADMIN_ROLE_REQUIRED, HttpStatus.FORBIDDEN, "Admin required"))
                .when(access)
                .requireAnyAdminGroup();

        AdminAnalyticsService service = new AdminAnalyticsService(jdbc, access, clock);

        assertThatThrownBy(() -> service.overview(30))
                .isInstanceOf(ApiException.class)
                .extracting("status")
                .isEqualTo(HttpStatus.FORBIDDEN);
        verify(access).requireAnyAdminGroup();
    }

    @Test
    void rejectsUnsupportedRangeDaysWithValidationError() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AdminAccessPolicy access = mock(AdminAccessPolicy.class);
        AppClock clock = mock(AppClock.class);

        AdminAnalyticsService service = new AdminAnalyticsService(jdbc, access, clock);

        assertThatThrownBy(() -> service.overview(365))
                .isInstanceOf(ApiException.class)
                .extracting("status")
                .isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
    }

    @Test
    void computesDeltaPercentageSafelyWithoutInfinityWhenPreviousIsZero() {
        assertThat(AdminAnalyticsService.computeDeltaPct(100L, 0L)).isNull();
        assertThat(AdminAnalyticsService.computeDeltaPct(0L, 0L)).isNull();
        assertThat(AdminAnalyticsService.computeDeltaPct(150L, 100L)).isEqualTo(50.0);
        assertThat(AdminAnalyticsService.computeDeltaPct(75L, 100L)).isEqualTo(-25.0);
    }
}
