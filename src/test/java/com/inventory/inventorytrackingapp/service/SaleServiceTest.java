package com.inventory.inventorytrackingapp.service;

import static com.inventory.inventorytrackingapp.TestData.product;
import static com.inventory.inventorytrackingapp.TestData.withId;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.inventory.inventorytrackingapp.data.entity.Product;
import com.inventory.inventorytrackingapp.data.entity.Sale;
import com.inventory.inventorytrackingapp.data.entity.SaleItem;
import com.inventory.inventorytrackingapp.data.enums.MovementType;
import com.inventory.inventorytrackingapp.data.enums.PaymentMethod;
import com.inventory.inventorytrackingapp.data.enums.SaleStatus;
import com.inventory.inventorytrackingapp.data.repository.SaleRepository;
import com.inventory.inventorytrackingapp.dto.request.PaymentRequest;
import com.inventory.inventorytrackingapp.dto.request.SaleRequest;
import com.inventory.inventorytrackingapp.dto.response.SaleResponse;
import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.test.util.ReflectionTestUtils;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class SaleServiceTest {

    @Mock SaleRepository sales;
    @Mock InventoryService inventory;
    @Mock CurrentUser currentUser;
    @InjectMocks SaleService service;

    private Product rice;   // id 10, 20 in stock, sells for 10.00

    @BeforeEach
    void setUp() {
        rice = product(10L, "Rice 5kg", "RICE-5", 20, 20);
        when(currentUser.businessId()).thenReturn(1L);
        when(currentUser.userId()).thenReturn(7L);
        when(currentUser.role()).thenReturn("MANAGER");
        when(sales.save(any(Sale.class))).thenAnswer(invocation -> {
            Sale saved = invocation.getArgument(0);
            ReflectionTestUtils.setField(saved, "id", 42L);
            return saved;
        });
        lock(rice);
    }

    private void lock(Product... products) {
        Map<Long, Product> map = new LinkedHashMap<>();
        for (Product p : products) {
            map.put(p.getId(), p);
        }
        when(inventory.lockProducts(eq(1L), any())).thenReturn(map);
    }

    private static SaleRequest.Item line(long productId, int quantity, String price) {
        return new SaleRequest.Item(productId, quantity, price == null ? null : new BigDecimal(price));
    }

    private static SaleRequest request(String customer, String discount, PaymentMethod method, String paid,
                                       SaleRequest.Item... items) {
        return new SaleRequest(customer, discount == null ? null : new BigDecimal(discount), method,
                paid == null ? null : new BigDecimal(paid), List.of(items));
    }

    private Sale completedSale() {
        Sale sale = new Sale();
        withId(sale, 42L);
        sale.setBusinessId(1L);
        sale.setStatus(SaleStatus.COMPLETED);
        sale.setSoldAt(Instant.now());
        sale.setTotal(new BigDecimal("20.00"));
        SaleItem item = new SaleItem();
        item.setProductId(10L);
        item.setProductName("Rice 5kg");
        item.setQuantity(2);
        item.setUnitPrice(new BigDecimal("10.00"));
        item.setUnitCost(new BigDecimal("8.00"));
        sale.addItem(item);
        return sale;
    }

    // ------------------------------------------------------------------ checkout

    @Test
    void aSaleIsPaidInFullByDefaultAndReducesStock() {
        SaleResponse response = service.checkout(request(null, null, PaymentMethod.CASH, null, line(10, 2, null)));

        assertThat(response.total()).isEqualByComparingTo("20.00");
        assertThat(response.amountPaid()).isEqualByComparingTo("20.00");
        assertThat(response.balance()).isEqualByComparingTo("0.00");
        assertThat(response.status()).isEqualTo(SaleStatus.COMPLETED);
        assertThat(response.receiptNo()).isEqualTo("R000042");
        assertThat(response.payments()).hasSize(1);
        assertThat(response.items()).hasSize(1);
        verify(inventory).record(rice, MovementType.SALE, -2, "SALE", 42L, null, 7L);
    }

    @Test
    void thePriceCanBeOverriddenAndADiscountApplied() {
        SaleResponse response = service.checkout(request(null, "5.00", PaymentMethod.CARD, null, line(10, 4, "12.50")));

        assertThat(response.total()).isEqualByComparingTo("45.00");   // 4 x 12.50 - 5.00
        assertThat(response.discount()).isEqualByComparingTo("5.00");
    }

    @Test
    void theItemKeepsTheNameAndPriceAtTheTimeOfSale() {
        SaleResponse response = service.checkout(request(null, null, PaymentMethod.CASH, null, line(10, 1, null)));
        assertThat(response.items().get(0).productName()).isEqualTo("Rice 5kg");
        assertThat(response.items().get(0).unitPrice()).isEqualByComparingTo("10.00");
    }

    @Test
    void aCreditSaleNeedsACustomerName() {
        assertThatThrownBy(() -> service.checkout(request(null, null, PaymentMethod.CASH, "5.00", line(10, 2, null))))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("customer name");
        verify(inventory, never()).record(any(), any(), anyInt(), any(), any(), any(), any());
    }

    @Test
    void aCreditSaleWithACustomerKeepsTheBalance() {
        SaleResponse response = service.checkout(request("Ada", null, PaymentMethod.CASH, "5.00", line(10, 2, null)));

        assertThat(response.customerName()).isEqualTo("Ada");
        assertThat(response.amountPaid()).isEqualByComparingTo("5.00");
        assertThat(response.balance()).isEqualByComparingTo("15.00");
    }

    @Test
    void aFullyUnpaidCreditSaleNeedsNoPaymentMethod() {
        SaleResponse response = service.checkout(request("Ada", null, null, "0.00", line(10, 2, null)));

        assertThat(response.amountPaid()).isEqualByComparingTo("0.00");
        assertThat(response.balance()).isEqualByComparingTo("20.00");
        assertThat(response.payments()).isEmpty();
    }

    @Test
    void aBlankCustomerNameCountsAsNoCustomer() {
        assertThatThrownBy(() -> service.checkout(request("   ", null, PaymentMethod.CASH, "5.00", line(10, 2, null))))
                .isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void aDiscountBiggerThanTheSaleIsRefused() {
        assertThatThrownBy(() -> service.checkout(request(null, "25.00", PaymentMethod.CASH, null, line(10, 2, null))))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("discount");
    }

    @Test
    void aDiscountEqualToTheSaleMakesItFree() {
        SaleResponse response = service.checkout(request(null, "20.00", null, null, line(10, 2, null)));
        assertThat(response.total()).isEqualByComparingTo("0.00");
        assertThat(response.payments()).isEmpty();
    }

    @Test
    void payingMoreThanTheTotalIsRefused() {
        assertThatThrownBy(() -> service.checkout(request(null, null, PaymentMethod.CASH, "20.01", line(10, 2, null))))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("more than the total");
    }

    @Test
    void aPaymentMethodIsRequiredWhenMoneyIsReceived() {
        assertThatThrownBy(() -> service.checkout(request(null, null, null, null, line(10, 2, null))))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("payment method");
    }

    @Test
    void anArchivedProductCannotBeSold() {
        rice.setActive(false);
        assertThatThrownBy(() -> service.checkout(request(null, null, PaymentMethod.CASH, null, line(10, 1, null))))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("archived");
    }

    @Test
    void whenStockIsInsufficientTheErrorIsPassedOn() {
        doThrow(new BusinessRuleException("Not enough stock for Rice 5kg"))
                .when(inventory).record(any(), any(), anyInt(), any(), any(), any(), any());

        assertThatThrownBy(() -> service.checkout(request(null, null, PaymentMethod.CASH, null, line(10, 500, null))))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("Not enough stock");
    }

    @Test
    void anAbsurdlyLargeSaleIsRefusedBeforeItCanOverflowTheDatabase() {
        assertThatThrownBy(() -> service.checkout(
                request(null, null, PaymentMethod.CASH, null, line(10, 2, "9999999999999.99"))))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("too large");
    }

    @Test
    void theSameProductOnTwoLinesIsRecordedTwice() {
        service.checkout(request(null, null, PaymentMethod.CASH, null, line(10, 3, null), line(10, 4, null)));

        verify(inventory).record(rice, MovementType.SALE, -3, "SALE", 42L, null, 7L);
        verify(inventory).record(rice, MovementType.SALE, -4, "SALE", 42L, null, 7L);
        verify(inventory, times(2)).record(any(), any(), anyInt(), any(), any(), any(), any());
    }

    @Test
    void aProductFromAnotherBusinessIsNotFound() {
        when(inventory.lockProducts(eq(1L), any())).thenThrow(new NotFoundException("Product", 999L));
        assertThatThrownBy(() -> service.checkout(request(null, null, PaymentMethod.CASH, null, line(999, 1, null))))
                .isInstanceOf(NotFoundException.class);
    }

    // ------------------------------------------------------------------ collecting a balance

    @Test
    void aBalanceCanBeCollectedInInstalments() {
        Sale sale = completedSale();
        sale.setAmountPaid(new BigDecimal("5.00"));
        when(sales.findByIdAndBusinessId(42L, 1L)).thenReturn(Optional.of(sale));

        SaleResponse after = service.pay(42L, new PaymentRequest(new BigDecimal("10.00"), PaymentMethod.TRANSFER));
        assertThat(after.balance()).isEqualByComparingTo("5.00");

        SaleResponse done = service.pay(42L, new PaymentRequest(new BigDecimal("5.00"), PaymentMethod.CASH));
        assertThat(done.balance()).isEqualByComparingTo("0.00");
    }

    @Test
    void aPaymentBiggerThanTheBalanceIsRefused() {
        Sale sale = completedSale();
        when(sales.findByIdAndBusinessId(42L, 1L)).thenReturn(Optional.of(sale));

        assertThatThrownBy(() -> service.pay(42L, new PaymentRequest(new BigDecimal("20.01"), PaymentMethod.CASH)))
                .isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void aPaymentOnAVoidedSaleIsRefused() {
        Sale sale = completedSale();
        sale.setStatus(SaleStatus.VOIDED);
        when(sales.findByIdAndBusinessId(42L, 1L)).thenReturn(Optional.of(sale));

        assertThatThrownBy(() -> service.pay(42L, new PaymentRequest(new BigDecimal("1.00"), PaymentMethod.CASH)))
                .isInstanceOf(BusinessRuleException.class);
    }

    // ------------------------------------------------------------------ voiding

    @Test
    void voidingPutsTheGoodsBackAndKeepsTheSaleOnRecord() {
        Sale sale = completedSale();
        when(sales.findByIdAndBusinessId(42L, 1L)).thenReturn(Optional.of(sale));

        SaleResponse response = service.voidSale(42L, "  customer changed mind ");

        assertThat(response.status()).isEqualTo(SaleStatus.VOIDED);
        assertThat(response.voidReason()).isEqualTo("customer changed mind");
        verify(inventory).record(rice, MovementType.RETURN, 2, "SALE_VOID", 42L, "customer changed mind", 7L);
    }

    @Test
    void aSaleCannotBeVoidedTwice() {
        Sale sale = completedSale();
        when(sales.findByIdAndBusinessId(42L, 1L)).thenReturn(Optional.of(sale));

        service.voidSale(42L, "first");
        assertThatThrownBy(() -> service.voidSale(42L, "second"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("already");
        verify(inventory, times(1)).record(any(), eq(MovementType.RETURN), anyInt(), any(), any(), any(), any());
    }

    // ------------------------------------------------------------------ tenant isolation

    @Test
    void aSaleOfAnotherBusinessLooksLikeItDoesNotExist() {
        // the repository is always asked with the caller's business id, so another business's sale is never found
        when(sales.findByIdAndBusinessId(99L, 1L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.get(99L)).isInstanceOf(NotFoundException.class);
        assertThatThrownBy(() -> service.voidSale(99L, "x")).isInstanceOf(NotFoundException.class);
        assertThatThrownBy(() -> service.pay(99L, new PaymentRequest(BigDecimal.ONE, PaymentMethod.CASH)))
                .isInstanceOf(NotFoundException.class);
    }

    // ------------------------------------------------------------------ idempotent checkout

    @Test
    void aRepeatedCheckoutWithTheSameKeyReturnsTheOriginalSaleAndSellsNothingMore() {
        Sale existing = completedSale();
        when(sales.findByBusinessIdAndIdempotencyKey(1L, "key-1")).thenReturn(Optional.of(existing));

        SaleResponse response = service.checkout(
                request(null, null, PaymentMethod.CASH, null, line(10, 2, null)), "key-1");

        assertThat(response.id()).isEqualTo(42L);
        verify(sales, never()).save(any());
        verify(inventory, never()).record(any(), any(), anyInt(), any(), any(), any(), any());
        verify(inventory, never()).lockProducts(any(), any());
    }

    @Test
    void aNewKeyIsStoredOnTheSaleWithoutSpaces() {
        service.checkout(request(null, null, PaymentMethod.CASH, null, line(10, 1, null)), "  key-2  ");

        org.mockito.ArgumentCaptor<Sale> captor = org.mockito.ArgumentCaptor.forClass(Sale.class);
        verify(sales).save(captor.capture());
        assertThat(captor.getValue().getIdempotencyKey()).isEqualTo("key-2");
    }

    @Test
    void aBlankKeyIsTreatedAsNoKey() {
        service.checkout(request(null, null, PaymentMethod.CASH, null, line(10, 1, null)), "   ");
        verify(sales, never()).findByBusinessIdAndIdempotencyKey(any(), any());
    }

    @Test
    void aKeyLongerThan64CharactersIsRefused() {
        assertThatThrownBy(() -> service.checkout(
                request(null, null, PaymentMethod.CASH, null, line(10, 1, null)), "k".repeat(65)))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("64");
    }

    // ------------------------------------------------------------------ staff pricing guardrails & returns

    @Test
    void staffCannotOverridePriceOrApplyDiscount() {
        when(currentUser.role()).thenReturn("STAFF");

        assertThatThrownBy(() -> service.checkout(request(null, "1.00", PaymentMethod.CASH, null, line(10, 1, null))))
                .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
        assertThatThrownBy(() -> service.checkout(request(null, null, PaymentMethod.CASH, null, line(10, 1, "5.00"))))
                .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);
        // Staff CAN sell at the catalog selling price with no discount
        SaleResponse ok = service.checkout(request(null, null, PaymentMethod.CASH, null, line(10, 1, null)));
        assertThat(ok.total()).isEqualByComparingTo("10.00");
    }

    @Test
    void partialAndFullCustomerReturnsRestockAndTrackRefunds() {
        Sale sale = completedSale();   // 2 x 10.00 = 20.00
        sale.setAmountPaid(new BigDecimal("20.00"));
        withId(sale.getItems().get(0), 100L);
        when(sales.findByIdAndBusinessId(42L, 1L)).thenReturn(Optional.of(sale));

        var partial = service.returnItems(42L, new com.inventory.inventorytrackingapp.dto.request.ReturnRequest(
                "damaged bag", List.of(new com.inventory.inventorytrackingapp.dto.request.ReturnRequest.Line(100L, 1))));
        assertThat(partial.status()).isEqualTo(SaleStatus.COMPLETED);
        assertThat(partial.total()).isEqualByComparingTo("10.00");
        assertThat(partial.amountPaid()).isEqualByComparingTo("10.00");
        assertThat(partial.refundedAmount()).isEqualByComparingTo("10.00");
        assertThat(partial.items().get(0).qtyReturned()).isEqualTo(1);
        verify(inventory).record(rice, MovementType.RETURN, 1, "SALE_RETURN", 42L, "damaged bag", 7L);

        var full = service.returnItems(42L, new com.inventory.inventorytrackingapp.dto.request.ReturnRequest(
                "returned rest", List.of(new com.inventory.inventorytrackingapp.dto.request.ReturnRequest.Line(100L, 1))));
        assertThat(full.status()).isEqualTo(SaleStatus.RETURNED);
        assertThat(full.total()).isEqualByComparingTo("0.00");
        assertThat(full.refundedAmount()).isEqualByComparingTo("20.00");
    }

    @Test
    void returningMoreThanBoughtIsRefused() {
        Sale sale = completedSale();
        withId(sale.getItems().get(0), 100L);
        when(sales.findByIdAndBusinessId(42L, 1L)).thenReturn(Optional.of(sale));

        assertThatThrownBy(() -> service.returnItems(42L, new com.inventory.inventorytrackingapp.dto.request.ReturnRequest(
                "too many", List.of(new com.inventory.inventorytrackingapp.dto.request.ReturnRequest.Line(100L, 3)))))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("only 2 still returnable");
    }
}
