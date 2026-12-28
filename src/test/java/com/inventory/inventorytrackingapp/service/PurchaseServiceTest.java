package com.inventory.inventorytrackingapp.service;

import static com.inventory.inventorytrackingapp.TestData.dealer;
import static com.inventory.inventorytrackingapp.TestData.product;
import static com.inventory.inventorytrackingapp.TestData.withId;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.inventory.inventorytrackingapp.data.entity.Dealer;
import com.inventory.inventorytrackingapp.data.entity.Product;
import com.inventory.inventorytrackingapp.data.entity.Purchase;
import com.inventory.inventorytrackingapp.data.entity.PurchaseItem;
import com.inventory.inventorytrackingapp.data.enums.MovementType;
import com.inventory.inventorytrackingapp.data.enums.PaymentMethod;
import com.inventory.inventorytrackingapp.data.enums.PurchaseStatus;
import com.inventory.inventorytrackingapp.data.repository.DealerRepository;
import com.inventory.inventorytrackingapp.data.repository.ProductRepository;
import com.inventory.inventorytrackingapp.data.repository.PurchaseRepository;
import com.inventory.inventorytrackingapp.dto.request.PaymentRequest;
import com.inventory.inventorytrackingapp.dto.request.PurchaseRequest;
import com.inventory.inventorytrackingapp.dto.request.ReceiveRequest;
import com.inventory.inventorytrackingapp.dto.response.PurchaseResponse;
import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import java.math.BigDecimal;
import java.time.LocalDate;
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
class PurchaseServiceTest {

    @Mock PurchaseRepository purchases;
    @Mock DealerRepository dealers;
    @Mock ProductRepository products;
    @Mock InventoryService inventory;
    @Mock SettingsService settings;
    @Mock CurrentUser currentUser;
    @InjectMocks PurchaseService service;

    private Dealer freshFoods;
    private Product rice;   // id 10, cost 8.00
    private Product oil;    // id 11, cost 8.00

    @BeforeEach
    void setUp() {
        freshFoods = dealer(3L, "Fresh Foods");
        rice = product(10L, "Rice 5kg", "RICE-5", 5, 10);
        oil = product(11L, "Oil 1L", "OIL-1", 30, 30);
        when(currentUser.businessId()).thenReturn(1L);
        when(currentUser.userId()).thenReturn(7L);
        when(settings.today(1L)).thenReturn(LocalDate.now());
        when(dealers.findByIdAndBusinessId(3L, 1L)).thenReturn(Optional.of(freshFoods));
        when(products.findByBusinessIdAndIdIn(eq(1L), any())).thenReturn(List.of(rice, oil));
        when(purchases.save(any(Purchase.class))).thenAnswer(invocation -> {
            Purchase saved = invocation.getArgument(0);
            ReflectionTestUtils.setField(saved, "id", 5L);
            return saved;
        });
        // the mocked inventory applies the stock change so reference-level logic can be observed
        doAnswer(invocation -> {
            Product p = invocation.getArgument(0);
            Integer change = invocation.getArgument(2);
            p.setQuantityOnHand(p.getQuantityOnHand() + change);
            return null;
        }).when(inventory).record(any(), any(), anyInt(), any(), any(), any(), any());
    }

    private static PurchaseRequest.Item item(long productId, int quantity, String cost) {
        return new PurchaseRequest.Item(productId, quantity, cost == null ? null : new BigDecimal(cost));
    }

    private Purchase orderedPurchase(int ordered) {
        Purchase p = new Purchase();
        withId(p, 5L);
        p.setBusinessId(1L);
        p.setDealer(freshFoods);
        p.setStatus(PurchaseStatus.ORDERED);
        p.setOrderDate(LocalDate.now());
        p.setCreatedBy(7L);
        PurchaseItem line = new PurchaseItem();
        withId(line, 100L);
        line.setProduct(rice);
        line.setQtyOrdered(ordered);
        line.setUnitCost(new BigDecimal("8.20"));
        p.addItem(line);
        p.recalculateTotal();
        when(purchases.findByIdAndBusinessId(5L, 1L)).thenReturn(Optional.of(p));
        when(inventory.lockProducts(eq(1L), any())).thenReturn(Map.of(10L, rice));
        return p;
    }

    // ------------------------------------------------------------------ create

    @Test
    void anOrderIsCreatedAsADraftWithTheRightTotal() {
        PurchaseResponse response = service.create(new PurchaseRequest(3L, " PO-1 ", null,
                List.of(item(10, 5, null), item(11, 2, "3.50"))));

        assertThat(response.status()).isEqualTo(PurchaseStatus.DRAFT);
        assertThat(response.total()).isEqualByComparingTo("47.00");   // 5 x 8.00 (product cost) + 2 x 3.50
        assertThat(response.balance()).isEqualByComparingTo("47.00");
        assertThat(response.refNo()).isEqualTo("PO-1");
        assertThat(response.dealerName()).isEqualTo("Fresh Foods");
        assertThat(response.orderDate()).isEqualTo(LocalDate.now());
        assertThat(response.items()).hasSize(2);
    }

    @Test
    void anUnknownDealerIsNotFound() {
        assertThatThrownBy(() -> service.create(new PurchaseRequest(99L, null, null, List.of(item(10, 1, null)))))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    void anArchivedDealerCannotReceiveNewOrders() {
        freshFoods.setActive(false);
        assertThatThrownBy(() -> service.create(new PurchaseRequest(3L, null, null, List.of(item(10, 1, null)))))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("archived");
    }

    @Test
    void aProductThatDoesNotExistInThisBusinessIsNotFound() {
        assertThatThrownBy(() -> service.create(new PurchaseRequest(3L, null, null,
                List.of(item(10, 1, null), item(999, 1, null)))))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    void anArchivedProductCannotBeOrdered() {
        oil.setActive(false);
        assertThatThrownBy(() -> service.create(new PurchaseRequest(3L, null, null, List.of(item(11, 1, null)))))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("archived");
    }

    @Test
    void anAbsurdlyLargeOrderIsRefused() {
        assertThatThrownBy(() -> service.create(new PurchaseRequest(3L, null, null,
                List.of(item(10, 2, "9999999999999.99")))))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("too large");
    }

    // ------------------------------------------------------------------ place and cancel

    @Test
    void onlyADraftCanBePlaced() {
        Purchase p = orderedPurchase(10);
        p.setStatus(PurchaseStatus.DRAFT);

        assertThat(service.place(5L).status()).isEqualTo(PurchaseStatus.ORDERED);
        assertThatThrownBy(() -> service.place(5L)).isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void aDraftOrAnOrderedPurchaseCanBeCancelled() {
        Purchase p = orderedPurchase(10);
        p.setStatus(PurchaseStatus.DRAFT);
        assertThat(service.cancel(5L).status()).isEqualTo(PurchaseStatus.CANCELLED);

        p.setStatus(PurchaseStatus.ORDERED);
        assertThat(service.cancel(5L).status()).isEqualTo(PurchaseStatus.CANCELLED);
    }

    @Test
    void aPartlyOrFullyReceivedPurchaseCannotBeCancelled() {
        Purchase p = orderedPurchase(10);
        p.setStatus(PurchaseStatus.PARTIALLY_RECEIVED);
        assertThatThrownBy(() -> service.cancel(5L)).isInstanceOf(BusinessRuleException.class);

        p.setStatus(PurchaseStatus.RECEIVED);
        assertThatThrownBy(() -> service.cancel(5L)).isInstanceOf(BusinessRuleException.class);
    }

    // ------------------------------------------------------------------ receiving

    @Test
    void receivingPartlyThenCompletelyMovesThroughTheStatuses() {
        orderedPurchase(10);

        PurchaseResponse partial = service.receive(5L, new ReceiveRequest(List.of(new ReceiveRequest.Line(100L, 4))));
        assertThat(partial.status()).isEqualTo(PurchaseStatus.PARTIALLY_RECEIVED);
        assertThat(partial.receivedDate()).isNull();
        verify(inventory).record(rice, MovementType.PURCHASE, 4, "PURCHASE", 5L, "Received from Fresh Foods", 7L);

        PurchaseResponse done = service.receive(5L, new ReceiveRequest(List.of(new ReceiveRequest.Line(100L, 6))));
        assertThat(done.status()).isEqualTo(PurchaseStatus.RECEIVED);
        assertThat(done.receivedDate()).isEqualTo(LocalDate.now());
    }

    @Test
    void receivingUpdatesTheCostAndRaisesTheReferenceLevel() {
        orderedPurchase(20);   // rice: 5 in stock, reference level 10, last cost 8.00

        service.receive(5L, new ReceiveRequest(List.of(new ReceiveRequest.Line(100L, 20))));

        assertThat(rice.getCostPrice()).isEqualByComparingTo("8.20");
        assertThat(rice.getQuantityOnHand()).isEqualTo(25);
        assertThat(rice.getReferenceLevel()).isEqualTo(25);
    }

    @Test
    void receivingMoreThanIsExpectedIsRefused() {
        orderedPurchase(10);
        assertThatThrownBy(() -> service.receive(5L, new ReceiveRequest(List.of(new ReceiveRequest.Line(100L, 11)))))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("only 10 still expected");
    }

    @Test
    void twoLinesInOneRequestCannotTogetherExceedWhatIsExpected() {
        orderedPurchase(10);
        assertThatThrownBy(() -> service.receive(5L, new ReceiveRequest(List.of(
                new ReceiveRequest.Line(100L, 6), new ReceiveRequest.Line(100L, 6)))))
                .isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void aDraftOrCancelledOrFullyReceivedPurchaseCannotBeReceived() {
        Purchase p = orderedPurchase(10);
        for (PurchaseStatus status : List.of(PurchaseStatus.DRAFT, PurchaseStatus.CANCELLED, PurchaseStatus.RECEIVED)) {
            p.setStatus(status);
            assertThatThrownBy(() -> service.receive(5L, new ReceiveRequest(List.of(new ReceiveRequest.Line(100L, 1)))))
                    .isInstanceOf(BusinessRuleException.class);
        }
    }

    @Test
    void aLineThatBelongsToAnotherPurchaseIsNotFound() {
        orderedPurchase(10);
        assertThatThrownBy(() -> service.receive(5L, new ReceiveRequest(List.of(new ReceiveRequest.Line(777L, 1)))))
                .isInstanceOf(NotFoundException.class);
    }

    // ------------------------------------------------------------------ paying the dealer

    @Test
    void paymentsReduceTheBalanceUntilItIsPaid() {
        orderedPurchase(10);   // total 82.00

        assertThat(service.pay(5L, new PaymentRequest(new BigDecimal("30.00"), PaymentMethod.TRANSFER)).balance())
                .isEqualByComparingTo("52.00");
        assertThat(service.pay(5L, new PaymentRequest(new BigDecimal("52.00"), PaymentMethod.CASH)).balance())
                .isEqualByComparingTo("0.00");
    }

    @Test
    void payingMoreThanTheBalanceIsRefused() {
        orderedPurchase(10);
        assertThatThrownBy(() -> service.pay(5L, new PaymentRequest(new BigDecimal("82.01"), PaymentMethod.CASH)))
                .isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void aDraftOrCancelledOrderCannotBePaid() {
        Purchase p = orderedPurchase(10);
        p.setStatus(PurchaseStatus.DRAFT);
        assertThatThrownBy(() -> service.pay(5L, new PaymentRequest(BigDecimal.ONE, PaymentMethod.CASH)))
                .isInstanceOf(BusinessRuleException.class);
        p.setStatus(PurchaseStatus.CANCELLED);
        assertThatThrownBy(() -> service.pay(5L, new PaymentRequest(BigDecimal.ONE, PaymentMethod.CASH)))
                .isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void aPurchaseOfAnotherBusinessIsNotFound() {
        when(purchases.findByIdAndBusinessId(99L, 1L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.get(99L)).isInstanceOf(NotFoundException.class);
    }

    @Test
    void aPaidOrderedPurchaseCannotBeCancelled() {
        orderedPurchase(10);   // total 82.00
        service.pay(5L, new PaymentRequest(new BigDecimal("20.00"), PaymentMethod.CASH));

        assertThatThrownBy(() -> service.cancel(5L))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("payments");
    }

    @Test
    void aPartiallyReceivedPurchaseCanBeShortClosedAndTotalAdjusted() {
        orderedPurchase(10);   // 10 x 8.20 = 82.00
        service.receive(5L, new ReceiveRequest(List.of(new ReceiveRequest.Line(100L, 4))));

        PurchaseResponse closed = service.close(5L);
        assertThat(closed.status()).isEqualTo(PurchaseStatus.RECEIVED);
        assertThat(closed.total()).isEqualByComparingTo("32.80");
        assertThat(closed.items().get(0).qtyOrdered()).isEqualTo(4);
        assertThat(closed.items().get(0).qtyReceived()).isEqualTo(4);
    }

    @Test
    void shortCloseIsRefusedIfAlreadyPaidMoreThanReceivedGoods() {
        orderedPurchase(10);   // 10 x 8.20 = 82.00
        service.receive(5L, new ReceiveRequest(List.of(new ReceiveRequest.Line(100L, 4)))); // received 32.80
        service.pay(5L, new PaymentRequest(new BigDecimal("50.00"), PaymentMethod.TRANSFER));

        assertThatThrownBy(() -> service.close(5L))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("already paid");
    }

    @Test
    void receivableListReturnsOpenOrdersWithoutPricingFields() {
        Purchase p = orderedPurchase(10);
        when(purchases.findByBusinessIdAndStatusInOrderByIdDesc(eq(1L), any(), any())).thenReturn(List.of(p));

        var list = service.listReceivable();
        assertThat(list).hasSize(1);
        assertThat(list.get(0).id()).isEqualTo(5L);
        assertThat(list.get(0).items().get(0).qtyRemaining()).isEqualTo(10);
    }
}
