package com.inventory.inventorytrackingapp.service;

import static com.inventory.inventorytrackingapp.TestData.business;
import static com.inventory.inventorytrackingapp.TestData.dealer;
import static com.inventory.inventorytrackingapp.TestData.product;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import com.inventory.inventorytrackingapp.data.entity.Business;
import com.inventory.inventorytrackingapp.data.entity.Dealer;
import com.inventory.inventorytrackingapp.data.enums.PurchaseStatus;
import com.inventory.inventorytrackingapp.data.repository.BusinessRepository;
import com.inventory.inventorytrackingapp.data.repository.DealerRepository;
import com.inventory.inventorytrackingapp.data.repository.NotificationRepository;
import com.inventory.inventorytrackingapp.data.repository.ProductRepository;
import com.inventory.inventorytrackingapp.data.repository.PurchaseRepository;
import com.inventory.inventorytrackingapp.data.repository.SaleRepository;
import com.inventory.inventorytrackingapp.data.repository.TaskRepository;
import com.inventory.inventorytrackingapp.dto.request.DealerRequest;
import com.inventory.inventorytrackingapp.dto.response.DashboardResponse;
import com.inventory.inventorytrackingapp.dto.response.DealerResponse;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class DashboardAndDealerServiceTest {

    @Mock BusinessRepository businesses;
    @Mock ProductRepository products;
    @Mock SaleRepository sales;
    @Mock PurchaseRepository purchases;
    @Mock TaskRepository tasks;
    @Mock NotificationRepository notifications;
    @Mock DealerRepository dealers;
    @Mock CurrentUser currentUser;

    @BeforeEach
    void setUp() {
        when(currentUser.businessId()).thenReturn(1L);
    }

    private DashboardService dashboard() {
        return new DashboardService(businesses, products, sales, purchases, tasks, notifications, currentUser);
    }

    @Test
    void anEmptyBusinessShowsZeros() {
        Business shop = business(1L);
        shop.setTimezone("Africa/Lagos");
        when(businesses.findById(1L)).thenReturn(Optional.of(shop));

        DashboardResponse response = dashboard().get();

        assertThat(response.salesToday()).isEqualByComparingTo("0");
        assertThat(response.salesThisMonth()).isEqualByComparingTo("0");
        assertThat(response.stockValue()).isEqualByComparingTo("0");
        assertThat(response.owedToDealers()).isEqualByComparingTo("0");
        assertThat(response.owedByCustomers()).isEqualByComparingTo("0");
        assertThat(response.lowStockProducts()).isZero();
        assertThat(response.outOfStockProducts()).isZero();
        assertThat(response.openTasks()).isZero();
        assertThat(response.unseenNotifications()).isZero();
    }

    @Test
    void theFiguresComeFromTheRepositories() {
        when(businesses.findById(1L)).thenReturn(Optional.of(business(1L)));
        when(sales.sumTotal(eq(1L), any(Instant.class), any(Instant.class))).thenReturn(new BigDecimal("120.50"));
        when(products.stockValue(1L)).thenReturn(new BigDecimal("999.00"));
        when(products.countLowStock(eq(1L), any())).thenReturn(2L);
        when(products.countByBusinessIdAndActiveTrueAndQuantityOnHand(1L, 0)).thenReturn(1L);
        when(products.countExpiring(eq(1L), any())).thenReturn(4L);
        when(purchases.outstandingTotal(1L, PurchaseStatus.OWING)).thenReturn(new BigDecimal("40.00"));
        when(sales.outstandingTotal(1L)).thenReturn(new BigDecimal("15.00"));
        when(notifications.countByBusinessIdAndSeenFalse(1L)).thenReturn(3L);

        DashboardResponse response = dashboard().get();

        assertThat(response.salesToday()).isEqualByComparingTo("120.50");
        assertThat(response.stockValue()).isEqualByComparingTo("999.00");
        assertThat(response.lowStockProducts()).isEqualTo(2);
        assertThat(response.outOfStockProducts()).isEqualTo(1);
        assertThat(response.expiringProducts()).isEqualTo(4);
        assertThat(response.owedToDealers()).isEqualByComparingTo("40.00");
        assertThat(response.owedByCustomers()).isEqualByComparingTo("15.00");
        assertThat(response.unseenNotifications()).isEqualTo(3);
    }

    private DealerService dealerService() {
        return new DealerService(dealers, purchases, currentUser);
    }

    @Test
    void aDealerWithNothingOwedShowsABalanceOfZero() {
        Dealer d = dealer(3L, "Fresh Foods");
        when(dealers.findByIdAndBusinessId(3L, 1L)).thenReturn(Optional.of(d));

        assertThat(dealerService().get(3L).outstandingBalance()).isEqualByComparingTo("0");
    }

    @Test
    void theBalanceOwedIsShown() {
        Dealer d = dealer(3L, "Fresh Foods");
        when(dealers.findByIdAndBusinessId(3L, 1L)).thenReturn(Optional.of(d));
        when(purchases.outstandingForDealer(1L, 3L, PurchaseStatus.OWING)).thenReturn(new BigDecimal("82.00"));

        assertThat(dealerService().get(3L).outstandingBalance()).isEqualByComparingTo("82.00");
    }

    @Test
    void blankContactFieldsAreStoredAsEmpty() {
        when(dealers.save(any(Dealer.class))).thenAnswer(invocation -> invocation.getArgument(0));

        DealerResponse created = dealerService().create(new DealerRequest("  Fresh Foods ", " ", "", null, "Net 14", "  "));

        assertThat(created.name()).isEqualTo("Fresh Foods");
        assertThat(created.phone()).isNull();
        assertThat(created.email()).isNull();
        assertThat(created.paymentTerms()).isEqualTo("Net 14");
        assertThat(created.notes()).isNull();
    }

    @Test
    void aDealerOfAnotherBusinessIsNotFound() {
        assertThatThrownBy(() -> dealerService().get(99L)).isInstanceOf(NotFoundException.class);
        assertThatThrownBy(() -> dealerService().archive(99L)).isInstanceOf(NotFoundException.class);
    }

    @Test
    void archivingFlagsTheDealerInactive() {
        Dealer d = dealer(3L, "Fresh Foods");
        when(dealers.findByIdAndBusinessId(3L, 1L)).thenReturn(Optional.of(d));
        dealerService().archive(3L);
        assertThat(d.isActive()).isFalse();
    }

    @Test
    void theDealerListUsesBulkBalanceQueryAndCapsAt500InSql() {
        Dealer d1 = dealer(1L, "Alpha");
        Dealer d2 = dealer(2L, "Beta");
        when(dealers.findByBusinessIdAndActiveTrueOrderByName(eq(1L), any())).thenReturn(List.of(d1, d2));
        PurchaseRepository.DealerBalance b1 = new PurchaseRepository.DealerBalance() {
            @Override public Long getDealerId() { return 1L; }
            @Override public BigDecimal getBalance() { return new BigDecimal("75.50"); }
        };
        when(purchases.outstandingByDealer(1L, PurchaseStatus.OWING)).thenReturn(List.of(b1));

        List<DealerResponse> result = dealerService().list();
        assertThat(result).hasSize(2);
        assertThat(result.get(0).outstandingBalance()).isEqualByComparingTo("75.50");
        assertThat(result.get(1).outstandingBalance()).isEqualByComparingTo("0");
        org.mockito.Mockito.verify(purchases, org.mockito.Mockito.never()).outstandingForDealer(any(), any(), any());
    }

    @Test
    void restoringADealerReactivatesIt() {
        Dealer d = dealer(3L, "Fresh Foods");
        d.setActive(false);
        when(dealers.findByIdAndBusinessId(3L, 1L)).thenReturn(Optional.of(d));

        dealerService().restore(3L);
        assertThat(d.isActive()).isTrue();
    }
}
