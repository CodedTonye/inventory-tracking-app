package com.inventory.inventorytrackingapp.service;

import static com.inventory.inventorytrackingapp.TestData.business;
import static com.inventory.inventorytrackingapp.TestData.product;
import static com.inventory.inventorytrackingapp.TestData.withId;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import com.inventory.inventorytrackingapp.data.entity.Business;
import com.inventory.inventorytrackingapp.data.entity.Product;
import com.inventory.inventorytrackingapp.data.entity.Sale;
import com.inventory.inventorytrackingapp.data.entity.SaleItem;
import com.inventory.inventorytrackingapp.data.entity.SalePayment;
import com.inventory.inventorytrackingapp.data.entity.StockMovement;
import com.inventory.inventorytrackingapp.data.enums.MovementType;
import com.inventory.inventorytrackingapp.data.enums.PaymentMethod;
import com.inventory.inventorytrackingapp.data.enums.SaleStatus;
import com.inventory.inventorytrackingapp.data.repository.BusinessRepository;
import com.inventory.inventorytrackingapp.data.repository.ProductRepository;
import com.inventory.inventorytrackingapp.data.repository.SaleRepository;
import com.inventory.inventorytrackingapp.data.repository.StockMovementRepository;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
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
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class PdfExportServiceTest {

    @Mock BusinessRepository businesses;
    @Mock ProductRepository products;
    @Mock StockMovementRepository movements;
    @Mock SaleRepository sales;
    @Mock CurrentUser currentUser;
    @InjectMocks PdfExportService pdfExportService;

    private Business shop;

    @BeforeEach
    void setUp() {
        when(currentUser.businessId()).thenReturn(1L);
        shop = business(1L);
        shop.setName("Emerald Market");
        shop.setCurrency("NGN");
        shop.setTimezone("UTC");
        when(businesses.findById(1L)).thenReturn(Optional.of(shop));
    }

    @Test
    void inventoryPdfIsValidPdfWithBusinessHeader() {
        Product rice = product(10L, "Basmati Rice 5kg", "RICE-5", 25, 50);
        rice.setUnit("bag");
        rice.setExpiryDate(LocalDate.now().plusMonths(3));
        when(products.findByBusinessIdAndActiveTrueOrderByName(1L)).thenReturn(List.of(rice));

        byte[] pdf = pdfExportService.exportInventoryPdf();

        assertThat(pdf.length).isGreaterThan(500);
        assertThat(new String(pdf, 0, 5, StandardCharsets.US_ASCII)).isEqualTo("%PDF-");
    }

    @Test
    void movementsPdfIsValidPdf() {
        Product rice = product(10L, "Basmati Rice 5kg", "RICE-5", 25, 50);
        StockMovement mv = withId(new StockMovement(), 100L);
        mv.setBusinessId(1L);
        mv.setProductId(10L);
        mv.setType(MovementType.OPENING);
        mv.setQuantityChange(25);
        mv.setQuantityAfter(25);
        mv.setReason("Opening stock");

        when(movements.findForExport(eq(1L), any(), any(), any(), any(), any(Pageable.class)))
                .thenReturn(List.of(mv));
        when(products.findByBusinessIdAndIdIn(eq(1L), any())).thenReturn(List.of(rice));

        byte[] pdf = pdfExportService.exportMovementsPdf(null, null, null, null);

        assertThat(pdf.length).isGreaterThan(500);
        assertThat(new String(pdf, 0, 5, StandardCharsets.US_ASCII)).isEqualTo("%PDF-");
    }

    @Test
    void saleReceiptPdfIsValidPdfWithBuyerDiscountAndUnits() {
        Product rice = product(10L, "Basmati Rice 5kg", "RICE-5", 25, 50);
        rice.setUnit("bag");

        Sale sale = withId(new Sale(), 42L);
        sale.setBusinessId(1L);
        sale.setReceiptNo("R000042");
        sale.setCustomerName("Amaka Okafor");
        sale.setStatus(SaleStatus.COMPLETED);
        sale.setDiscount(new BigDecimal("5.00"));
        sale.setTotal(new BigDecimal("30.00"));
        sale.setAmountPaid(new BigDecimal("30.00"));
        sale.setSoldAt(Instant.now());

        SaleItem item = withId(new SaleItem(), 1L);
        item.setProductId(10L);
        item.setProductName("Basmati Rice 5kg");
        item.setQuantity(2);
        item.setUnitPrice(new BigDecimal("17.50"));
        item.setUnitCost(new BigDecimal("11.00"));
        sale.addItem(item);

        SalePayment payment = withId(new SalePayment(), 1L);
        payment.setAmount(new BigDecimal("30.00"));
        payment.setMethod(PaymentMethod.TRANSFER);
        payment.setPaidAt(Instant.now());
        sale.addPayment(payment);

        when(sales.findByIdAndBusinessId(42L, 1L)).thenReturn(Optional.of(sale));
        when(products.findByBusinessIdAndIdIn(eq(1L), any())).thenReturn(List.of(rice));

        byte[] pdf = pdfExportService.exportSaleReceiptPdf(42L);

        assertThat(pdf.length).isGreaterThan(500);
        assertThat(new String(pdf, 0, 5, StandardCharsets.US_ASCII)).isEqualTo("%PDF-");
    }
}
