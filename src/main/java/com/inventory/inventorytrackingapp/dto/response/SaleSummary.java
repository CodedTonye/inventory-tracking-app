package com.inventory.inventorytrackingapp.dto.response;

import com.inventory.inventorytrackingapp.data.entity.Sale;
import com.inventory.inventorytrackingapp.data.enums.SaleStatus;
import java.math.BigDecimal;
import java.time.Instant;
public record SaleSummary(Long id, String receiptNo, String customerName, SaleStatus status, BigDecimal total,
                          BigDecimal amountPaid, BigDecimal balance, Instant soldAt) {

    public static SaleSummary from(Sale s) {
        return new SaleSummary(s.getId(), s.getReceiptNo(), s.getCustomerName(), s.getStatus(), s.getTotal(),
                s.getAmountPaid(), s.balance(), s.getSoldAt());
    }
}
