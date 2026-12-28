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
import com.inventory.inventorytrackingapp.data.enums.PurchaseStatus;
import com.inventory.inventorytrackingapp.data.enums.SaleStatus;
import com.inventory.inventorytrackingapp.data.repository.BusinessRepository;
import com.inventory.inventorytrackingapp.data.repository.ProductRepository;
import com.inventory.inventorytrackingapp.data.repository.PurchaseRepository;
import com.inventory.inventorytrackingapp.data.repository.SaleRepository;
import com.inventory.inventorytrackingapp.dto.response.BusinessAnalysisResponse;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import java.math.BigDecimal;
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

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class BusinessAnalysisServiceTest {

    @Mock BusinessRepository businesses;
    @Mock ProductRepository products;
    @Mock SaleRepository sales;
    @Mock PurchaseRepository purchases;
    @Mock CurrentUser currentUser;
    @InjectMocks BusinessAnalysisService service;

    @BeforeEach
    void setUp() {
        when(currentUser.businessId()).thenReturn(1L);
        Business b = business(1L);
        b.setName("Pereowei Mart");
        b.setCurrency("NGN");
        b.setDefaultLowStockPct(new BigDecimal("40.00"));
        when(businesses.findById(1L)).thenReturn(Optional.of(b));
    }

    @Test
    void computesHealthScoreTopProductsAndExpiryRestockAdvice() {
        Product rice = product(10L, "Basmati Rice 5kg", "RICE-5", 30, 50);
        rice.setCostPrice(new BigDecimal("16000.00"));
        rice.setSellingPrice(new BigDecimal("24000.00"));

        Product milk = product(11L, "Oat Milk 1L", "MILK-1", 10, 40);
        milk.setCostPrice(new BigDecimal("2500.00"));
        milk.setSellingPrice(new BigDecimal("4500.00"));
        milk.setExpiryDate(LocalDate.now().plusMonths(9)); // within 1 year

        Product beans = product(12L, "Espresso Beans 1kg", "COF-1", 0, 20);

        Sale s = withId(new Sale(), 100L);
        s.setBusinessId(1L);
        s.setStatus(SaleStatus.COMPLETED);
        s.setTotal(new BigDecimal("48000.00"));
        s.setAmountPaid(new BigDecimal("48000.00"));
        s.setDiscount(BigDecimal.ZERO);
        s.setSoldAt(Instant.now());

        SaleItem item = withId(new SaleItem(), 1L);
        item.setProductId(10L);
        item.setProductName("Basmati Rice 5kg");
        item.setQuantity(2);
        item.setUnitPrice(new BigDecimal("24000.00"));
        item.setUnitCost(new BigDecimal("16000.00"));
        s.addItem(item);

        when(sales.findCompletedWithItemsInRange(eq(1L), any(), any())).thenReturn(List.of(s));
        when(sales.sumTotal(eq(1L), any(), any())).thenReturn(new BigDecimal("40000.00"));
        when(products.findByBusinessIdAndActiveTrueOrderByName(1L)).thenReturn(List.of(rice, milk, beans));
        when(sales.outstandingTotal(1L)).thenReturn(BigDecimal.ZERO);
        when(purchases.outstandingTotal(1L, PurchaseStatus.OWING)).thenReturn(BigDecimal.ZERO);

        BusinessAnalysisResponse res = service.analyze();

        assertThat(res.businessName()).isEqualTo("Pereowei Mart");
        assertThat(res.currency()).isEqualTo("NGN");
        assertThat(res.revenueLast30Days()).isEqualByComparingTo("48000.00");
        assertThat(res.grossProfitLast30Days()).isEqualByComparingTo("16000.00");
        assertThat(res.revenueGrowthPct()).isEqualByComparingTo("20.00");
        assertThat(res.expiringSkuCount()).isEqualTo(1);
        assertThat(res.expiringStockValue()).isEqualByComparingTo("25000.00");
        assertThat(res.outOfStockSkuCount()).isEqualTo(1);
        assertThat(res.topProducts()).hasSize(1);
        assertThat(res.topProducts().get(0).productName()).isEqualTo("Basmati Rice 5kg");
        assertThat(res.advice()).extracting(BusinessAnalysisResponse.AdviceItem::category)
                .contains("EXPIRY", "STOCK", "REVENUE");
        assertThat(res.healthScore()).isBetween(15, 100);
    }

    @Test
    void newBusinessEntityDefaultsToFortyPercentLowStockThreshold() {
        Business fresh = new Business();
        assertThat(fresh.getDefaultLowStockPct()).isEqualByComparingTo("40.00");
    }
}
