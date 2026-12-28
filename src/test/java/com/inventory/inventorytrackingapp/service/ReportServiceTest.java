package com.inventory.inventorytrackingapp.service;

import static com.inventory.inventorytrackingapp.TestData.business;
import static com.inventory.inventorytrackingapp.TestData.product;
import static com.inventory.inventorytrackingapp.TestData.withId;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import com.inventory.inventorytrackingapp.data.entity.Product;
import com.inventory.inventorytrackingapp.data.entity.Sale;
import com.inventory.inventorytrackingapp.data.entity.SaleItem;
import com.inventory.inventorytrackingapp.data.entity.StockMovement;
import com.inventory.inventorytrackingapp.data.enums.MovementType;
import com.inventory.inventorytrackingapp.data.enums.SaleStatus;
import com.inventory.inventorytrackingapp.data.repository.BusinessRepository;
import com.inventory.inventorytrackingapp.data.repository.ProductRepository;
import com.inventory.inventorytrackingapp.data.repository.SaleRepository;
import com.inventory.inventorytrackingapp.data.repository.StockMovementRepository;
import com.inventory.inventorytrackingapp.dto.response.SalesReportResponse;
import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ReportServiceTest {

    @Mock BusinessRepository businesses;
    @Mock SaleRepository sales;
    @Mock ProductRepository products;
    @Mock StockMovementRepository movements;
    @Mock CurrentUser currentUser;
    @InjectMocks ReportService service;

    @BeforeEach
    void setUp() {
        when(currentUser.businessId()).thenReturn(1L);
        when(businesses.findById(1L)).thenReturn(Optional.of(business(1L)));
    }

    @Test
    void salesSummaryCalculatesRevenueCogsProfitAndMarginUsingSnapshots() {
        Sale s = withId(new Sale(), 10L);
        s.setBusinessId(1L);
        s.setStatus(SaleStatus.COMPLETED);
        s.setDiscount(new BigDecimal("5.00"));
        s.setTotal(new BigDecimal("45.00"));
        s.setAmountPaid(new BigDecimal("30.00"));
        SaleItem item = new SaleItem();
        item.setProductId(1L);
        item.setProductName("Rice 5kg");
        item.setQuantity(5);
        item.setQtyReturned(0);
        item.setUnitPrice(new BigDecimal("10.00"));
        item.setUnitCost(new BigDecimal("6.00"));
        s.addItem(item);

        Instant from = Instant.parse("2026-01-01T00:00:00Z");
        Instant to = Instant.parse("2026-02-01T00:00:00Z");
        when(sales.findCompletedWithItemsInRange(1L, from, to)).thenReturn(List.of(s));

        SalesReportResponse report = service.salesSummary(from, to);
        assertThat(report.saleCount()).isEqualTo(1);
        assertThat(report.itemsSold()).isEqualTo(5);
        assertThat(report.grossRevenue()).isEqualByComparingTo("50.00");
        assertThat(report.discounts()).isEqualByComparingTo("5.00");
        assertThat(report.netRevenue()).isEqualByComparingTo("45.00");
        assertThat(report.costOfGoodsSold()).isEqualByComparingTo("30.00");
        assertThat(report.grossProfit()).isEqualByComparingTo("15.00");
        assertThat(report.grossMarginPct()).isEqualByComparingTo("33.33");
        assertThat(report.collectedAmount()).isEqualByComparingTo("30.00");
        assertThat(report.outstandingAmount()).isEqualByComparingTo("15.00");
    }

    @Test
    void invalidDateRangeIsRefused() {
        Instant t = Instant.parse("2026-02-01T00:00:00Z");
        assertThatThrownBy(() -> service.salesSummary(t, t)).isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void inventoryCsvEscapesCommasQuotesAndFormulas() {
        Product p = product(1L, "=SUM(A1), \"Special\"", "SKU-1", 4, 20);
        p.setCategory("Food");
        when(products.findByBusinessIdAndActiveTrueOrderByName(1L)).thenReturn(List.of(p));

        String csv = service.exportInventoryCsv();
        assertThat(csv).contains("\"'=SUM(A1), \"\"Special\"\"\"");
        assertThat(csv).contains("SKU-1");
    }

    @Test
    void movementsCsvIncludesHeaderAndRows() {
        StockMovement m = withId(new StockMovement(), 9L);
        m.setProductId(10L);
        m.setType(MovementType.ADJUSTMENT);
        m.setQuantityChange(-2);
        m.setQuantityAfter(8);
        m.setReason("damaged");
        when(movements.findForExport(eq(1L), any(), any(), any(), any(), any())).thenReturn(List.of(m));

        String csv = service.exportMovementsCsv(null, null, null, null);
        assertThat(csv).startsWith("Id,CreatedAt,ProductId,Type,");
        assertThat(csv).contains("9,,10,ADJUSTMENT,-2,8,,,damaged,");
    }
}
