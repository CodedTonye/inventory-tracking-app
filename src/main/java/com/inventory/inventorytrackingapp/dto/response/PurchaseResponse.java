package com.inventory.inventorytrackingapp.dto.response;

import com.inventory.inventorytrackingapp.data.entity.Purchase;
import com.inventory.inventorytrackingapp.data.enums.PaymentMethod;
import com.inventory.inventorytrackingapp.data.enums.PurchaseStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
public record PurchaseResponse(Long id, Long dealerId, String dealerName, String refNo, PurchaseStatus status,
                               LocalDate orderDate, LocalDate receivedDate, BigDecimal total,
                               BigDecimal amountPaid, BigDecimal balance,
                               List<ItemResponse> items, List<PaymentResponse> payments) {

    public record ItemResponse(Long id, Long productId, String productName, int qtyOrdered, int qtyReceived,
                               BigDecimal unitCost) {
    }

    public record PaymentResponse(Long id, BigDecimal amount, PaymentMethod method, Instant paidAt) {
    }

    /** Must be called inside a transaction: it reads lazy relations. */
    public static PurchaseResponse from(Purchase p) {
        return new PurchaseResponse(p.getId(), p.getDealer().getId(), p.getDealer().getName(), p.getRefNo(),
                p.getStatus(), p.getOrderDate(), p.getReceivedDate(), p.getTotal(), p.getAmountPaid(), p.balance(),
                p.getItems().stream().map(i -> new ItemResponse(i.getId(), i.getProduct().getId(),
                        i.getProduct().getName(), i.getQtyOrdered(), i.getQtyReceived(), i.getUnitCost())).toList(),
                p.getPayments().stream().map(x -> new PaymentResponse(x.getId(), x.getAmount(), x.getMethod(),
                        x.getPaidAt())).toList());
    }
}
