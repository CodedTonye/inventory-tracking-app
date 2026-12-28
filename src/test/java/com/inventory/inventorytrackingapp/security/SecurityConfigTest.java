package com.inventory.inventorytrackingapp.security;

import static org.assertj.core.api.Assertions.assertThat;

import com.inventory.inventorytrackingapp.config.AppProperties;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;

class SecurityConfigTest {

    @Test
    void corsAllowsIdempotencyKeyHeaderAndExposesRetryAfter() {
        AppProperties props = new AppProperties(
                new AppProperties.Jwt("01234567890123456789012345678901", 480),
                new AppProperties.Notifications(false, "no-reply@test.local"),
                new AppProperties.Cors(List.of("https://app.example.com")));

        CorsConfigurationSource source = new SecurityConfig().corsConfigurationSource(props);
        MockHttpServletRequest req = new MockHttpServletRequest("OPTIONS", "/api/sales");
        CorsConfiguration config = source.getCorsConfiguration(req);

        assertThat(config).isNotNull();
        assertThat(config.getAllowedHeaders()).contains("Authorization", "Content-Type", "Idempotency-Key");
        assertThat(config.getExposedHeaders()).contains("Retry-After");
    }
}
