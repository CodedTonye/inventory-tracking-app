package com.inventory.inventorytrackingapp.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
/** Typed access to the "app.*" section of application.yml. */
@ConfigurationProperties(prefix = "app")
public record AppProperties(Jwt jwt, Notifications notifications, Cors cors) {

    public record Jwt(String secret, long ttlMinutes) {
    }

    public record Notifications(boolean emailEnabled, String from) {
    }

    public record Cors(List<String> allowedOrigins) {
    }
}
