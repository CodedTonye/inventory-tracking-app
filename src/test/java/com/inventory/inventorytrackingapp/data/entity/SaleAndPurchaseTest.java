package com.inventory.inventorytrackingapp.data.entity;

import static org.assertj.core.api.Assertions.assertThat;

import com.inventory.inventorytrackingapp.data.enums.PaymentMethod;
import java.math.BigDecimal;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class SaleAndPurchaseTest {

    private static BigDecimal d(String v) {
        return new BigDecimal(v);
    }

    @Test
    void saleLineTotalIsPriceTimesQuantity() {
        SaleItem item = new SaleItem();
        item.setUnitPrice(d("12.50"));
        item.setQuantity(4);
        assertThat(item.lineTotal()).isEqualByComparingTo("50.00");
    }

    @Test
    void salePaymentsReduceTheBalance() {
        Sale sale = new Sale();
        sale.setTotal(d("100.00"));
        assertThat(sale.balance()).isEqualByComparingTo("100.00");

        SalePayment first = new SalePayment();
        first.setAmount(d("40.00"));
        first.setMethod(PaymentMethod.CASH);
        first.setPaidAt(Instant.now());
        sale.addPayment(first);

        SalePayment second = new SalePayment();
        second.setAmount(d("60.00"));
        second.setMethod(PaymentMethod.TRANSFER);
        second.setPaidAt(Instant.now());
        sale.addPayment(second);

        assertThat(sale.getAmountPaid()).isEqualByComparingTo("100.00");
        assertThat(sale.balance()).isEqualByComparingTo("0.00");
        assertThat(sale.getPayments()).hasSize(2).allMatch(p -> p.getSale() == sale);
    }

    @Test
    void purchaseTotalIsTheSumOfItsLines() {
        Purchase purchase = new Purchase();
        PurchaseItem a = new PurchaseItem();
        a.setQtyOrdered(10);
        a.setUnitCost(d("8.20"));
        PurchaseItem b = new PurchaseItem();
        b.setQtyOrdered(3);
        b.setUnitCost(d("1.10"));
        purchase.addItem(a);
        purchase.addItem(b);
        purchase.recalculateTotal();

        assertThat(purchase.getTotal()).isEqualByComparingTo("85.30");
        assertThat(purchase.balance()).isEqualByComparingTo("85.30");
        assertThat(a.getPurchase()).isSameAs(purchase);
    }

    @Test
    void anEmptyPurchaseHasATotalOfZero() {
        Purchase purchase = new Purchase();
        purchase.recalculateTotal();
        assertThat(purchase.getTotal()).isEqualByComparingTo("0");
    }

    @Test
    void purchasePaymentsReduceTheBalance() {
        Purchase purchase = new Purchase();
        purchase.setTotal(d("85.30"));
        PurchasePayment payment = new PurchasePayment();
        payment.setAmount(d("30.00"));
        purchase.addPayment(payment);
        assertThat(purchase.balance()).isEqualByComparingTo("55.30");
    }
}
