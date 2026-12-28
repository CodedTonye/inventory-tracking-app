package com.inventory.inventorytrackingapp.service;

import static com.inventory.inventorytrackingapp.TestData.dealer;
import static com.inventory.inventorytrackingapp.TestData.product;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.inventory.inventorytrackingapp.data.entity.Product;
import com.inventory.inventorytrackingapp.data.enums.MovementType;
import com.inventory.inventorytrackingapp.data.repository.DealerRepository;
import com.inventory.inventorytrackingapp.data.repository.ProductRepository;
import com.inventory.inventorytrackingapp.dto.request.ProductRequest;
import com.inventory.inventorytrackingapp.dto.response.ProductResponse;
import com.inventory.inventorytrackingapp.exception.ConflictException;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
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
class ProductServiceTest {

    @Mock ProductRepository products;
    @Mock DealerRepository dealers;
    @Mock SettingsService settings;
    @Mock InventoryService inventory;
    @Mock AlertService alerts;
    @Mock CurrentUser currentUser;
    @InjectMocks ProductService service;

    @BeforeEach
    void setUp() {
        when(currentUser.businessId()).thenReturn(1L);
        when(currentUser.userId()).thenReturn(7L);
        when(settings.defaultLowStockPct(1L)).thenReturn(new BigDecimal("20.00"));
    }

    private static ProductRequest request(String sku, Integer reference, Integer opening, Long dealerId) {
        return new ProductRequest(sku, "Rice 5kg", null, null, new BigDecimal("8.00"), new BigDecimal("11.50"),
                reference, null, dealerId, opening);
    }

    @Test
    void aNewProductWithOpeningStockRecordsItAndUsesItAsTheReferenceLevel() {
        ProductResponse response = service.create(request("RICE-5", null, 20, null));

        assertThat(response.referenceLevel()).isEqualTo(20);
        assertThat(response.unit()).isEqualTo("piece");
        verify(inventory).record(any(Product.class), eq(MovementType.OPENING), eq(20), eq("PRODUCT"), any(),
                eq("Opening stock"), eq(7L));
    }

    @Test
    void anExplicitReferenceLevelWinsOverTheOpeningQuantity() {
        assertThat(service.create(request("RICE-5", 50, 20, null)).referenceLevel()).isEqualTo(50);
    }

    @Test
    void aProductWithoutOpeningStockWritesNoLedgerRow() {
        ProductResponse response = service.create(request("RICE-5", null, null, null));

        assertThat(response.quantityOnHand()).isZero();
        assertThat(response.referenceLevel()).isZero();
        verify(inventory, never()).record(any(), any(), anyInt(), any(), any(), any(), any());
    }

    @Test
    void theSkuIsTrimmed() {
        assertThat(service.create(request("  RICE-5  ", null, null, null)).sku()).isEqualTo("RICE-5");
    }

    @Test
    void aDuplicateSkuIsAConflict() {
        when(products.existsByBusinessIdAndSkuIgnoreCase(1L, "RICE-5")).thenReturn(true);
        assertThatThrownBy(() -> service.create(request("RICE-5", null, 1, null)))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("RICE-5");
        verify(products, never()).save(any());
    }

    @Test
    void aPreferredDealerFromAnotherBusinessIsNotFound() {
        assertThatThrownBy(() -> service.create(request("RICE-5", null, null, 99L)))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    void aKnownPreferredDealerIsAccepted() {
        when(dealers.findByIdAndBusinessId(3L, 1L)).thenReturn(Optional.of(dealer(3L, "Fresh Foods")));
        assertThat(service.create(request("RICE-5", null, null, 3L)).preferredDealerId()).isEqualTo(3L);
    }

    @Test
    void changingTheSkuToOneThatExistsIsAConflict() {
        Product rice = product(10L, "Rice 5kg", "RICE-5", 5, 20);
        when(products.findByIdAndBusinessId(10L, 1L)).thenReturn(Optional.of(rice));
        when(products.existsByBusinessIdAndSkuIgnoreCase(1L, "OIL-1")).thenReturn(true);

        assertThatThrownBy(() -> service.update(10L, request("OIL-1", null, null, null)))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void keepingTheSameSkuInADifferentCaseIsNotAConflict() {
        Product rice = product(10L, "Rice 5kg", "RICE-5", 5, 20);
        when(products.findByIdAndBusinessId(10L, 1L)).thenReturn(Optional.of(rice));
        when(products.existsByBusinessIdAndSkuIgnoreCase(1L, "rice-5")).thenReturn(true);

        ProductResponse response = service.update(10L, request("rice-5", null, null, null));
        assertThat(response.sku()).isEqualTo("rice-5");
    }

    @Test
    void anUpdateNeverChangesTheQuantityAndRechecksTheAlertRule() {
        Product rice = product(10L, "Rice 5kg", "RICE-5", 5, 20);
        when(products.findByIdAndBusinessId(10L, 1L)).thenReturn(Optional.of(rice));

        service.update(10L, new ProductRequest("RICE-5", "Rice", "bag", "Grocery", new BigDecimal("9.00"),
                new BigDecimal("12.00"), 40, new BigDecimal("30.00"), null, 9999));

        assertThat(rice.getQuantityOnHand()).isEqualTo(5);
        assertThat(rice.getReferenceLevel()).isEqualTo(40);
        assertThat(rice.getReorderPct()).isEqualByComparingTo("30.00");
        verify(alerts).evaluate(rice, 5);
    }

    @Test
    void updatingAnUnknownProductIsNotFound() {
        assertThatThrownBy(() -> service.update(99L, request("X", null, null, null)))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    void archivingHidesTheProductButKeepsIt() {
        Product rice = product(10L, "Rice 5kg", "RICE-5", 5, 20);
        when(products.findByIdAndBusinessId(10L, 1L)).thenReturn(Optional.of(rice));

        service.archive(10L);
        assertThat(rice.isActive()).isFalse();
        service.archive(10L);   // archiving twice is harmless
        assertThat(rice.isActive()).isFalse();
    }

    @Test
    void archivingAnUnknownProductIsNotFound() {
        assertThatThrownBy(() -> service.archive(99L)).isInstanceOf(NotFoundException.class);
    }

    @Test
    void listingCapsThePageSizeAndIgnoresUnknownSortFields() {
        Product rice = product(10L, "Rice 5kg", "RICE-5", 5, 20);
        when(products.findByBusinessIdAndActiveTrue(eq(1L), any(Pageable.class))).thenReturn(new PageImpl<>(List.of(rice)));

        service.list(null, PageRequest.of(0, 5000, Sort.by("passwordHash")));

        ArgumentCaptor<Pageable> captor = ArgumentCaptor.forClass(Pageable.class);
        verify(products).findByBusinessIdAndActiveTrue(eq(1L), captor.capture());
        assertThat(captor.getValue().getPageSize()).isEqualTo(100);
        assertThat(captor.getValue().getSort().stream().map(Sort.Order::getProperty)).containsExactly("name");
    }

    @Test
    void aSearchTermUsesTheSearchQuery() {
        when(products.search(eq(1L), eq("rice"), any(Pageable.class))).thenReturn(new PageImpl<>(List.of()));
        service.list("  rice ", PageRequest.of(0, 20));
        verify(products).search(eq(1L), eq("rice"), any(Pageable.class));
        verify(products, never()).findByBusinessIdAndActiveTrue(any(), any());
    }

    @Test
    void theLowStockListFlagsEachProduct() {
        Product low = product(10L, "Rice 5kg", "RICE-5", 2, 20);
        when(products.findLowStock(eq(1L), any(), any(Pageable.class))).thenReturn(List.of(low));

        List<ProductResponse> result = service.lowStock();
        assertThat(result).hasSize(1);
        assertThat(result.get(0).lowStock()).isTrue();
        assertThat(result.get(0).lowStockThreshold()).isEqualTo(4);
    }

    @Test
    void theLowStockListRequestsAtMost500ProductsFromSql() {
        when(products.findLowStock(eq(1L), any(), any(Pageable.class))).thenReturn(List.of());
        service.lowStock();

        ArgumentCaptor<Pageable> captor = ArgumentCaptor.forClass(Pageable.class);
        verify(products).findLowStock(eq(1L), any(), captor.capture());
        assertThat(captor.getValue().getPageSize()).isEqualTo(500);
    }

    @Test
    void restoringAProductReactivatesItAndReEvaluatesAlerts() {
        Product rice = product(10L, "Rice 5kg", "RICE-5", 2, 20);
        rice.setActive(false);
        when(products.findByIdAndBusinessId(10L, 1L)).thenReturn(Optional.of(rice));

        ProductResponse restored = service.restore(10L);
        assertThat(rice.isActive()).isTrue();
        assertThat(restored.active()).isTrue();
        verify(alerts).evaluate(rice, 2);
        verify(alerts).evaluateExpiry(eq(rice), any(LocalDate.class));
    }

    @Test
    void creatingProductWithExpiryWithinOneYearEvaluatesExpiryAlert() {
        LocalDate soon = LocalDate.now().plusMonths(10);
        ProductRequest req = new ProductRequest("MILK-1", "Almond Milk", "carton", "Dairy",
                new BigDecimal("2.00"), new BigDecimal("4.00"), 20, null, null, 10, soon);

        ProductResponse created = service.create(req);

        assertThat(created.expiryDate()).isEqualTo(soon);
        assertThat(created.expiringSoon()).isTrue();
        assertThat(created.expired()).isFalse();
        verify(alerts).evaluateExpiry(any(Product.class), any(LocalDate.class));
    }

    @Test
    void autoGeneratesSkuWhenOmittedOrBlank() {
        ProductResponse created = service.create(new ProductRequest("   ", "Organic Almond Milk", "carton", "Dairy",
                new BigDecimal("2500.00"), new BigDecimal("4500.00"), 20, null, null, 10, null));

        assertThat(created.sku()).startsWith("ORG-ALM-");
    }

    @Test
    void trashRetentionSupportsRestorePermanentDeleteAndClearAll() {
        Product rice = product(10L, "Rice 5kg", "RICE-5", 5, 20);
        when(products.findByIdAndBusinessId(10L, 1L)).thenReturn(Optional.of(rice));

        service.archive(10L);
        assertThat(rice.isActive()).isFalse();
        assertThat(rice.getDeletedAt()).isNotNull();
        assertThat(rice.daysLeftInTrash(Instant.now())).isEqualTo(30L);

        service.deleteFromTrash(10L);
        assertThat(rice.isPurged()).isTrue();
        assertThat(rice.getDeletedAt()).isNull();
        assertThat(rice.getSku()).contains("~DEL-10");

        Product oil = product(11L, "Olive Oil", "OIL-1", 3, 10);
        oil.setActive(false);
        oil.setDeletedAt(Instant.now());
        when(products.findTrash(eq(1L), any(Instant.class))).thenReturn(List.of(oil));

        assertThat(service.clearTrash()).isEqualTo(1);
        assertThat(oil.isPurged()).isTrue();
    }
}
