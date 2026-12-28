package com.inventory.inventorytrackingapp.dto.response;

import com.inventory.inventorytrackingapp.data.entity.Purchase;
import com.inventory.inventorytrackingapp.data.enums.PurchaseStatus;
import java.math.BigDecimal;
import java.time.LocalDate;
/** The light version used in lists: no items, so no extra queries. */
public record PurchaseSummary(Long id, String dealerName, String refNo, PurchaseStatus status, LocalDate orderDate,
                              BigDecimal total, BigDecimal amountPaid, BigDecimal balance) {

    public static PurchaseSummary from(Purchase p) {
        return new PurchaseSummary(p.getId(), p.getDealer().getName(), p.getRefNo(), p.getStatus(),
                p.getOrderDate(), p.getTotal(), p.getAmountPaid(), p.balance());
    }
}
