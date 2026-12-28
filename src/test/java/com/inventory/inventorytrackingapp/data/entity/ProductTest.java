package com.inventory.inventorytrackingapp.data.entity;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

/** Plain unit tests: no Spring, no database. */
class ProductTest {

    private static final BigDecimal DEFAULT_PCT = new BigDecimal("20.00");

    private Product product(int referenceLevel, int quantity, BigDecimal override) {
        Product p = new Product();
        p.setReferenceLevel(referenceLevel);
        p.setQuantityOnHand(quantity);
        p.setReorderPct(override);
        return p;
    }

    @Test
    void thresholdUsesTheBusinessDefaultWhenThereIsNoOverride() {
        assertThat(product(200, 100, null).lowStockThreshold(DEFAULT_PCT)).isEqualTo(40);
    }

    @Test
    void thresholdUsesTheProductOverrideWhenPresent() {
        assertThat(product(200, 100, new BigDecimal("10.00")).lowStockThreshold(DEFAULT_PCT)).isEqualTo(20);
    }

    @Test
    void lowWhenQuantityIsAtOrBelowTheThreshold() {
        assertThat(product(200, 40, null).isLowStock(DEFAULT_PCT)).isTrue();
        assertThat(product(200, 41, null).isLowStock(DEFAULT_PCT)).isFalse();
    }

    @Test
    void thresholdIsRoundedDown() {
        // 50 x 25% = 12.5 units, so 12 is low and 13 is not.
        assertThat(product(50, 12, new BigDecimal("25.00")).isLowStock(DEFAULT_PCT)).isTrue();
        assertThat(product(50, 13, new BigDecimal("25.00")).isLowStock(DEFAULT_PCT)).isFalse();
    }

    @Test
    void aProductWithoutAReferenceLevelNeverAlerts() {
        assertThat(product(0, 0, null).isLowStock(DEFAULT_PCT)).isFalse();
    }

    @Test
    void zeroPercentMeansOnlyAlertWhenCompletelyOut() {
        assertThat(product(100, 0, BigDecimal.ZERO).isLowStock(DEFAULT_PCT)).isTrue();
        assertThat(product(100, 1, BigDecimal.ZERO).isLowStock(DEFAULT_PCT)).isFalse();
    }

    @Test
    void hundredPercentMeansAlertAtOrBelowTheReferenceLevel() {
        assertThat(product(100, 100, new BigDecimal("100.00")).isLowStock(DEFAULT_PCT)).isTrue();
        assertThat(product(100, 101, new BigDecimal("100.00")).isLowStock(DEFAULT_PCT)).isFalse();
    }

    @Test
    void fractionalPercentagesWork() {
        // 200 x 12.5% = 25
        assertThat(product(200, 25, new BigDecimal("12.50")).isLowStock(DEFAULT_PCT)).isTrue();
        assertThat(product(200, 26, new BigDecimal("12.50")).isLowStock(DEFAULT_PCT)).isFalse();
    }

    @Test
    void largeReferenceLevelsDoNotOverflow() {
        assertThat(product(1_000_000_000, 1, new BigDecimal("99.99")).lowStockThreshold(DEFAULT_PCT))
                .isEqualTo(999_900_000);
    }
}
