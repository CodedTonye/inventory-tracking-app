package com.inventory.inventorytrackingapp.service;

import static com.inventory.inventorytrackingapp.TestData.business;
import static com.inventory.inventorytrackingapp.TestData.product;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.inventory.inventorytrackingapp.data.entity.Business;
import com.inventory.inventorytrackingapp.data.entity.Product;
import com.inventory.inventorytrackingapp.data.enums.NotificationType;
import com.inventory.inventorytrackingapp.data.repository.BusinessRepository;
import com.inventory.inventorytrackingapp.data.repository.ProductRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class AlertServiceTest {

    @Mock SettingsService settings;
    @Mock NotificationService notifications;
    @Mock ProductRepository products;
    @Mock BusinessRepository businesses;
    @InjectMocks AlertService alerts;

    @BeforeEach
    void defaultPercentageIs20() {
        when(settings.defaultLowStockPct(1L)).thenReturn(new BigDecimal("20.00"));
    }

    private Product p(int referenceLevel, int quantity) {
        return product(10L, "Rice 5kg", "RICE-5", quantity, referenceLevel);
    }

    @Test
    void raisesOneAlertWhenStockFallsToTheThreshold() {
        Product product = p(100, 20);   // 20% of 100 = 20, so 20 is low

        alerts.evaluate(product, 25);

        assertThat(product.isLowStockAlerted()).isTrue();
        verify(notifications).create(eq(1L), eq(10L), eq(NotificationType.LOW_STOCK), anyString());
    }

    @Test
    void theAlertMessageNamesTheProductAndTheNumbers() {
        Product product = p(100, 15);
        alerts.evaluate(product, 25);

        ArgumentCaptor<String> message = ArgumentCaptor.forClass(String.class);
        verify(notifications).create(eq(1L), eq(10L), eq(NotificationType.LOW_STOCK), message.capture());
        assertThat(message.getValue()).contains("Rice 5kg").contains("RICE-5").contains("15").contains("20");
    }

    @Test
    void doesNotAlertAgainWhileTheProductStaysLow() {
        Product product = p(100, 20);

        alerts.evaluate(product, 25);
        product.setQuantityOnHand(15);
        alerts.evaluate(product, 20);

        verify(notifications, times(1)).create(any(), any(), any(), anyString());
    }

    @Test
    void escalatesOnceWhenTheProductRunsOut() {
        Product product = p(100, 5);
        product.setLowStockAlerted(true);
        product.setQuantityOnHand(0);

        alerts.evaluate(product, 5);

        verify(notifications).create(eq(1L), eq(10L), eq(NotificationType.OUT_OF_STOCK), anyString());
    }

    @Test
    void doesNotRepeatTheOutOfStockAlertWhileStillAtZero() {
        Product product = p(100, 0);
        product.setLowStockAlerted(true);

        alerts.evaluate(product, 0);

        verify(notifications, never()).create(any(), any(), any(), anyString());
    }

    @Test
    void aProductThatGoesStraightToZeroRaisesOneOutOfStockAlert() {
        Product product = p(100, 0);

        alerts.evaluate(product, 50);

        verify(notifications, times(1)).create(eq(1L), eq(10L), eq(NotificationType.OUT_OF_STOCK), anyString());
    }

    @Test
    void restockingResetsTheFlagSoTheNextDropAlertsAgain() {
        Product product = p(100, 90);
        product.setLowStockAlerted(true);

        alerts.evaluate(product, 10);

        assertThat(product.isLowStockAlerted()).isFalse();
        verify(notifications, never()).create(any(), any(), any(), anyString());

        product.setQuantityOnHand(10);
        alerts.evaluate(product, 90);
        verify(notifications, times(1)).create(any(), any(), any(), anyString());
    }

    @Test
    void noAlertWhenStockIsHealthy() {
        Product product = p(100, 60);
        alerts.evaluate(product, 61);
        assertThat(product.isLowStockAlerted()).isFalse();
        verify(notifications, never()).create(any(), any(), any(), anyString());
    }

    @Test
    void theProductsOwnPercentageBeatsTheBusinessDefault() {
        Product product = p(100, 25);
        product.setReorderPct(new BigDecimal("30.00"));   // alert level 30, the business default would be 20

        alerts.evaluate(product, 40);

        verify(notifications).create(eq(1L), eq(10L), eq(NotificationType.LOW_STOCK), anyString());
    }

    @Test
    void aProductWithNoReferenceLevelNeverAlerts() {
        Product product = p(0, 0);
        alerts.evaluate(product, 5);
        verify(notifications, never()).create(any(), any(), any(), anyString());
    }

    @Test
    void theDailyCheckCatchesNewlyLowProductsAndResetsRecoveredOnes() {
        Business shop = business(1L);
        Product nowLow = p(100, 10);                  // became low because the percentage was raised
        Product recovered = product(11L, "Oil", "OIL", 90, 100);
        recovered.setLowStockAlerted(true);           // flag is stale: stock is healthy again
        when(businesses.findAll()).thenReturn(List.of(shop));
        when(products.findLowStock(eq(1L), any())).thenReturn(List.of(nowLow));
        when(products.findByBusinessIdAndLowStockAlertedTrue(1L)).thenReturn(List.of(recovered));

        alerts.runDailyCheck();

        assertThat(nowLow.isLowStockAlerted()).isTrue();
        assertThat(recovered.isLowStockAlerted()).isFalse();
        verify(notifications, times(1)).create(any(), any(), any(), anyString());
    }

    @Test
    void aFailureInOneBusinessDoesNotStopOtherBusinessesInDailyCheck() {
        Business broken = business(1L);
        Business healthy = business(2L);
        Product low = product(20L, "Salt", "SALT", 1, 20);
        low.setBusinessId(2L);

        when(businesses.findAll()).thenReturn(List.of(broken, healthy));
        when(products.findLowStock(eq(1L), any())).thenThrow(new RuntimeException("optimistic lock conflict"));
        when(products.findLowStock(eq(2L), any())).thenReturn(List.of(low));
        when(products.findByBusinessIdAndLowStockAlertedTrue(2L)).thenReturn(List.of());
        when(settings.defaultLowStockPct(2L)).thenReturn(new BigDecimal("20.00"));

        alerts.runDailyCheck();

        assertThat(low.isLowStockAlerted()).isTrue();
        verify(notifications, times(1)).create(eq(2L), eq(20L), eq(NotificationType.LOW_STOCK), anyString());
    }

    @Test
    void raisesExpiringSoonAlertStartingOneYearBeforeExpiryAndDeduplicates() {
        LocalDate today = LocalDate.of(2026, 6, 1);
        Product milk = p(50, 40);
        milk.setExpiryDate(today.plusMonths(11)); // within 1 year (12 months)

        alerts.evaluateExpiry(milk, today);
        alerts.evaluateExpiry(milk, today); // second call does not duplicate

        assertThat(milk.isExpiryAlerted()).isTrue();
        verify(notifications, times(1)).create(eq(1L), eq(10L), eq(NotificationType.EXPIRING_SOON), anyString());
    }

    @Test
    void doesNotAlertWhenExpiryIsMoreThanOneYearAwayAndResetsFlag() {
        LocalDate today = LocalDate.of(2026, 6, 1);
        Product milk = p(50, 40);
        milk.setExpiryAlerted(true);
        milk.setExpiryDate(today.plusMonths(12).plusDays(1));

        alerts.evaluateExpiry(milk, today);

        assertThat(milk.isExpiryAlerted()).isFalse();
        verify(notifications, never()).create(any(), any(), any(), anyString());
    }

    @Test
    void raisesExpiredAlertWhenExpiryDateHasPassed() {
        LocalDate today = LocalDate.of(2026, 6, 1);
        Product yogurt = p(50, 20);
        yogurt.setExpiryDate(today.minusDays(2));

        alerts.evaluateExpiry(yogurt, today);

        assertThat(yogurt.isExpiryAlerted()).isTrue();
        verify(notifications, times(1)).create(eq(1L), eq(10L), eq(NotificationType.EXPIRED), anyString());
    }
}
