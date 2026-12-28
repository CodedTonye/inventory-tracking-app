package com.inventory.inventorytrackingapp.service;

import static com.inventory.inventorytrackingapp.TestData.product;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.inventory.inventorytrackingapp.data.entity.Product;
import com.inventory.inventorytrackingapp.data.entity.StockMovement;
import com.inventory.inventorytrackingapp.data.enums.MovementType;
import com.inventory.inventorytrackingapp.data.repository.ProductRepository;
import com.inventory.inventorytrackingapp.data.repository.StockMovementRepository;
import com.inventory.inventorytrackingapp.dto.request.AdjustmentRequest;
import com.inventory.inventorytrackingapp.dto.response.MovementResponse;
import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class InventoryServiceTest {

    @Mock StockMovementRepository movements;
    @Mock AlertService alerts;
    @Mock ProductRepository products;
    @Mock CurrentUser currentUser;
    @InjectMocks InventoryService inventory;

    @BeforeEach
    void setUp() {
        when(currentUser.businessId()).thenReturn(1L);
        when(currentUser.userId()).thenReturn(7L);
    }

    @Test
    void aSaleReducesStockWritesTheLedgerAndChecksTheAlertRule() {
        Product product = product(10L, "Rice 5kg", "RICE-5", 10, 20);

        inventory.record(product, MovementType.SALE, -3, "SALE", 99L, null, 7L);

        assertThat(product.getQuantityOnHand()).isEqualTo(7);
        verify(movements).save(any(StockMovement.class));
        verify(alerts).evaluate(product, 10);
    }

    @Test
    void theLedgerRowDescribesTheChange() {
        Product product = product(10L, "Rice 5kg", "RICE-5", 10, 20);
        inventory.record(product, MovementType.PURCHASE, 5, "PURCHASE", 77L, "Received", 7L);

        ArgumentCaptor<StockMovement> captor = ArgumentCaptor.forClass(StockMovement.class);
        verify(movements).save(captor.capture());
        StockMovement row = captor.getValue();
        assertThat(row.getBusinessId()).isEqualTo(1L);
        assertThat(row.getProductId()).isEqualTo(10L);
        assertThat(row.getType()).isEqualTo(MovementType.PURCHASE);
        assertThat(row.getQuantityChange()).isEqualTo(5);
        assertThat(row.getQuantityAfter()).isEqualTo(15);
        assertThat(row.getReferenceType()).isEqualTo("PURCHASE");
        assertThat(row.getReferenceId()).isEqualTo(77L);
        assertThat(row.getReason()).isEqualTo("Received");
        assertThat(row.getCreatedBy()).isEqualTo(7L);
    }

    @Test
    void stockCanNeverGoNegative() {
        Product product = product(10L, "Rice 5kg", "RICE-5", 2, 20);

        assertThatThrownBy(() -> inventory.record(product, MovementType.SALE, -3, "SALE", 99L, null, 7L))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("Not enough stock");

        assertThat(product.getQuantityOnHand()).isEqualTo(2);
        verifyNoInteractions(movements, alerts);
    }

    @Test
    void sellingExactlyWhatIsLeftIsAllowed() {
        Product product = product(10L, "Rice 5kg", "RICE-5", 3, 20);
        inventory.record(product, MovementType.SALE, -3, "SALE", 99L, null, 7L);
        assertThat(product.getQuantityOnHand()).isZero();
    }

    @Test
    void stockCannotExceedTheMaximumAndCannotOverflow() {
        Product product = product(10L, "Rice 5kg", "RICE-5", 999_999_999, 20);

        assertThatThrownBy(() -> inventory.record(product, MovementType.PURCHASE, 2, "PURCHASE", 1L, null, 7L))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("cannot exceed");
        assertThat(product.getQuantityOnHand()).isEqualTo(999_999_999);

        Product nearInt = product(11L, "Big", "BIG", Integer.MAX_VALUE, 20);
        assertThatThrownBy(() -> inventory.record(nearInt, MovementType.ADJUSTMENT, 5, "ADJUSTMENT", null, "x", 7L))
                .isInstanceOf(BusinessRuleException.class);
    }

    // ------------------------------------------------------------------ adjustments

    @Test
    void anAdjustmentOfZeroIsRefused() {
        assertThatThrownBy(() -> inventory.adjust(new AdjustmentRequest(10L, 0, "recount")))
                .isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void anAdjustmentIsRecordedWithATrimmedReason() {
        Product product = product(10L, "Rice 5kg", "RICE-5", 10, 20);
        when(products.lockAll(eq(1L), any())).thenReturn(List.of(product));

        MovementResponse response = inventory.adjust(new AdjustmentRequest(10L, -4, "  damaged in storage "));

        assertThat(product.getQuantityOnHand()).isEqualTo(6);
        assertThat(response.type()).isEqualTo(MovementType.ADJUSTMENT);
        assertThat(response.quantityChange()).isEqualTo(-4);
        assertThat(response.reason()).isEqualTo("damaged in storage");
    }

    @Test
    void adjustingAProductThatIsNotInThisBusinessIsNotFound() {
        when(products.lockAll(eq(1L), any())).thenReturn(List.of());
        assertThatThrownBy(() -> inventory.adjust(new AdjustmentRequest(999L, 1, "found")))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    void anAdjustmentCannotTakeStockBelowZero() {
        Product product = product(10L, "Rice 5kg", "RICE-5", 2, 20);
        when(products.lockAll(eq(1L), any())).thenReturn(List.of(product));
        assertThatThrownBy(() -> inventory.adjust(new AdjustmentRequest(10L, -3, "lost")))
                .isInstanceOf(BusinessRuleException.class);
    }

    // ------------------------------------------------------------------ locking and history

    @Test
    void lockingTheSameProductTwiceReturnsItOnce() {
        Product product = product(10L, "Rice 5kg", "RICE-5", 10, 20);
        when(products.lockAll(eq(1L), any())).thenReturn(List.of(product));

        Map<Long, Product> locked = inventory.lockProducts(1L, List.of(10L, 10L));
        assertThat(locked).containsOnlyKeys(10L);
    }

    @Test
    void lockingFailsWhenAnyProductIsMissing() {
        Product product = product(10L, "Rice 5kg", "RICE-5", 10, 20);
        when(products.lockAll(eq(1L), any())).thenReturn(List.of(product));

        assertThatThrownBy(() -> inventory.lockProducts(1L, List.of(10L, 11L))).isInstanceOf(NotFoundException.class);
    }

    @Test
    void historyIsNewestFirstAndIgnoresClientSorting() {
        when(movements.findByBusinessIdOrderByIdDesc(eq(1L), any(Pageable.class))).thenReturn(new PageImpl<>(List.of()));
        inventory.history(null, PageRequest.of(0, 20, Sort.by("quantityChange")));

        ArgumentCaptor<Pageable> captor = ArgumentCaptor.forClass(Pageable.class);
        verify(movements).findByBusinessIdOrderByIdDesc(eq(1L), captor.capture());
        assertThat(captor.getValue().getSort().isSorted()).isFalse();
    }

    @Test
    void historyCanBeFilteredByProduct() {
        when(movements.findByBusinessIdAndProductIdOrderByIdDesc(eq(1L), eq(10L), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
        assertThat(inventory.history(10L, PageRequest.of(0, 20)).getTotalElements()).isZero();
        verify(movements).findByBusinessIdAndProductIdOrderByIdDesc(eq(1L), eq(10L), any(Pageable.class));
    }
}
