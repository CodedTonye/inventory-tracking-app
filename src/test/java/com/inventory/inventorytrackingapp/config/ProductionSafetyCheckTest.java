package com.inventory.inventorytrackingapp.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

class ProductionSafetyCheckTest {

    private static final String STRONG_SECRET = "Zk3pQ9vL2xR7mT5wY8nB4cH6jD1fG0sA";

    @Test
    void strongValuesAreAccepted() {
        assertThat(ProductionSafetyCheck.problems(STRONG_SECRET, "a-long-random-db-password")).isEmpty();
        new ProductionSafetyCheck(STRONG_SECRET, "a-long-random-db-password").afterPropertiesSet();
    }

    @Test
    void theDevelopmentSecretIsRefused() {
        assertThat(ProductionSafetyCheck.problems("dev-only-secret-change-me-please-0123456789", "a-long-random-db-password"))
                .hasSize(1).first().asString().contains("JWT_SECRET");
    }

    @Test
    void aShortOrMissingSecretIsRefused() {
        assertThat(ProductionSafetyCheck.problems("short", "a-long-random-db-password")).isNotEmpty();
        assertThat(ProductionSafetyCheck.problems(null, "a-long-random-db-password")).isNotEmpty();
    }

    @Test
    void wellKnownOrEmptyDatabasePasswordsAreRefused() {
        for (String weak : new String[] {"inventory", "root", "password", "", "  "}) {
            assertThat(ProductionSafetyCheck.problems(STRONG_SECRET, weak)).as(weak).isNotEmpty();
        }
        assertThat(ProductionSafetyCheck.problems(STRONG_SECRET, null)).isNotEmpty();
    }

    @Test
    void theApplicationRefusesToStartWithUnsafeSettings() {
        assertThatThrownBy(() -> new ProductionSafetyCheck("short", "root").afterPropertiesSet())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Unsafe production configuration")
                .hasMessageContaining("JWT_SECRET")
                .hasMessageContaining("DB_PASSWORD");
    }

    @Test
    void wildcardOrBlankCorsOriginsAreRefusedInProd() {
        assertThat(ProductionSafetyCheck.problems(STRONG_SECRET, "a-long-random-db-password", java.util.List.of("*")))
                .anySatisfy(msg -> assertThat(msg).contains("CORS_ALLOWED_ORIGINS"));
        assertThat(ProductionSafetyCheck.problems(STRONG_SECRET, "a-long-random-db-password", java.util.List.of()))
                .anySatisfy(msg -> assertThat(msg).contains("CORS_ALLOWED_ORIGINS"));
    }
}
