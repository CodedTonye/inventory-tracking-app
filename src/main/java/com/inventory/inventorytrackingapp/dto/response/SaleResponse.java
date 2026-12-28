package com.inventory.inventorytrackingapp.dto.response;

import com.inventory.inventorytrackingapp.data.entity.Sale;
import com.inventory.inventorytrackingapp.data.enums.PaymentMethod;
import com.inventory.inventorytrackingapp.data.enums.SaleStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
public record SaleResponse(Long id, String receiptNo, String customerName, SaleStatus status, BigDecimal discount,
                           BigDecimal total, BigDecimal amountPaid, BigDecimal refundedAmount, BigDecimal balance,
                           String voidReason, Instant soldAt, List<ItemResponse> items,
                           List<PaymentResponse> payments) {

    public record ItemResponse(Long id, Long productId, String productName, int quantity, int qtyReturned,
                               BigDecimal unitPrice, BigDecimal lineTotal) {
    }

    public record PaymentResponse(Long id, BigDecimal amount, PaymentMethod method, Instant paidAt) {
    }

    public static SaleResponse from(Sale s) {
        return new SaleResponse(s.getId(), s.getReceiptNo(), s.getCustomerName(), s.getStatus(), s.getDiscount(),
                s.getTotal(), s.getAmountPaid(), s.getRefundedAmount(), s.balance(), s.getVoidReason(), s.getSoldAt(),
                s.getItems().stream().map(i -> new ItemResponse(i.getId(), i.getProductId(), i.getProductName(),
                        i.getQuantity(), i.getQtyReturned(), i.getUnitPrice(), i.lineTotal())).toList(),
                s.getPayments().stream().map(p -> new PaymentResponse(p.getId(), p.getAmount(), p.getMethod(),
                        p.getPaidAt())).toList());
    }
}
