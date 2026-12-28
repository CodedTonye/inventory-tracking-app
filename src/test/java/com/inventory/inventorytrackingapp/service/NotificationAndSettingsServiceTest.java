package com.inventory.inventorytrackingapp.service;

import static com.inventory.inventorytrackingapp.TestData.business;
import static com.inventory.inventorytrackingapp.TestData.withId;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.inventory.inventorytrackingapp.data.entity.Business;
import com.inventory.inventorytrackingapp.data.entity.Notification;
import com.inventory.inventorytrackingapp.data.enums.NotificationType;
import com.inventory.inventorytrackingapp.data.repository.BusinessRepository;
import com.inventory.inventorytrackingapp.data.repository.NotificationRepository;
import com.inventory.inventorytrackingapp.dto.request.SettingsRequest;
import com.inventory.inventorytrackingapp.dto.response.NotificationResponse;
import com.inventory.inventorytrackingapp.dto.response.SettingsResponse;
import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import java.math.BigDecimal;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.context.ApplicationEventPublisher;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class NotificationAndSettingsServiceTest {

    @Mock NotificationRepository notificationRepository;
    @Mock ApplicationEventPublisher events;
    @Mock BusinessRepository businesses;
    @Mock CurrentUser currentUser;

    private NotificationService notifications;
    private SettingsService settings;

    @BeforeEach
    void setUp() {
        when(currentUser.businessId()).thenReturn(1L);
        notifications = new NotificationService(notificationRepository, events, currentUser);
        settings = new SettingsService(businesses, currentUser);
    }

    // ------------------------------------------------------------------ notifications

    @Test
    void creatingANotificationSavesItAndPublishesAnEvent() {
        notifications.create(1L, 10L, NotificationType.LOW_STOCK, "Low stock: Rice");

        ArgumentCaptor<Notification> saved = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository).save(saved.capture());
        assertThat(saved.getValue().getBusinessId()).isEqualTo(1L);
        assertThat(saved.getValue().getProductId()).isEqualTo(10L);
        assertThat(saved.getValue().isSeen()).isFalse();

        ArgumentCaptor<NotificationCreated> event = ArgumentCaptor.forClass(NotificationCreated.class);
        verify(events).publishEvent(event.capture());
        assertThat(event.getValue().type()).isEqualTo(NotificationType.LOW_STOCK);
        assertThat(event.getValue().message()).isEqualTo("Low stock: Rice");
    }

    @Test
    void markingANotificationSeenWorksOnlyInsideTheCallersBusiness() {
        Notification n = withId(new Notification(), 3L);
        n.setBusinessId(1L);
        n.setType(NotificationType.LOW_STOCK);
        n.setMessage("m");
        when(notificationRepository.findByIdAndBusinessId(3L, 1L)).thenReturn(Optional.of(n));

        NotificationResponse response = notifications.markSeen(3L);
        assertThat(response.seen()).isTrue();

        assertThatThrownBy(() -> notifications.markSeen(4L)).isInstanceOf(NotFoundException.class);
    }

    @Test
    void markAllSeenReportsHowManyWereUpdated() {
        when(notificationRepository.markAllSeen(1L)).thenReturn(5);
        assertThat(notifications.markAllSeen()).isEqualTo(5);
    }

    // ------------------------------------------------------------------ settings

    @Test
    void onlyNgnCurrencyCodeIsAcceptedAndNormalised() {
        assertThat(SettingsService.validCurrency(" ngn ")).isEqualTo("NGN");
        assertThat(SettingsService.validCurrency("NGN")).isEqualTo("NGN");
        assertThatThrownBy(() -> SettingsService.validCurrency("USD"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("NGN");
        assertThatThrownBy(() -> SettingsService.validCurrency("ZZZ")).isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> SettingsService.validCurrency("12")).isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void timeZonesAreValidated() {
        assertThat(SettingsService.validZone("  Africa/Lagos ")).isEqualTo("Africa/Lagos");
        assertThatThrownBy(() -> SettingsService.validZone("Mars/Olympus")).isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void settingsAreUpdatedAndNormalised() {
        Business shop = business(1L);
        when(businesses.findById(1L)).thenReturn(Optional.of(shop));

        SettingsResponse response = settings.update(
                new SettingsRequest("NewName", "ngn", " Africa/Lagos ", new BigDecimal("15.00")));

        assertThat(response.name()).isEqualTo("NewName");
        assertThat(response.currency()).isEqualTo("NGN");
        assertThat(response.timezone()).isEqualTo("Africa/Lagos");
        assertThat(response.defaultLowStockPct()).isEqualByComparingTo("15.00");
    }

    @Test
    void invalidSettingsAreRefused() {
        Business shop = business(1L);
        when(businesses.findById(1L)).thenReturn(Optional.of(shop));

        assertThatThrownBy(() -> settings.update(new SettingsRequest("ValidShop", "USD", "UTC", BigDecimal.TEN)))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("NGN");
        assertThatThrownBy(() -> settings.update(new SettingsRequest("A b c", "NGN", "UTC", BigDecimal.TEN)))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("3 letters");
        assertThatThrownBy(() -> settings.update(new SettingsRequest("AB", "NGN", "UTC", BigDecimal.TEN)))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("3 letters");
    }

    @Test
    void aMissingBusinessIsNotFound() {
        when(businesses.findById(any())).thenReturn(Optional.empty());
        assertThatThrownBy(() -> settings.defaultLowStockPct(1L)).isInstanceOf(NotFoundException.class);
    }
}
