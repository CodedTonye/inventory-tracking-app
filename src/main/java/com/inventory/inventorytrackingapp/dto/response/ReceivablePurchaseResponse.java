package com.inventory.inventorytrackingapp.dto.response;

import com.inventory.inventorytrackingapp.data.entity.Purchase;
import com.inventory.inventorytrackingapp.data.enums.PurchaseStatus;
import java.time.LocalDate;
import java.util.List;

/**
 * Staff-safe view of open purchase orders waiting to be received.
 * Intentionally omits supplier pricing (unitCost, total) and payment balances.
 */
public record ReceivablePurchaseResponse(Long id, Long dealerId, String dealerName, String refNo,
                                         PurchaseStatus status, LocalDate orderDate, List<ItemResponse> items) {

    public record ItemResponse(Long id, Long productId, String productName, int qtyOrdered, int qtyReceived,
                               int qtyRemaining) {
    }

    /** Must be called inside a transaction: reads lazy relations. */
    public static ReceivablePurchaseResponse from(Purchase p) {
        return new ReceivablePurchaseResponse(p.getId(), p.getDealer().getId(), p.getDealer().getName(),
                p.getRefNo(), p.getStatus(), p.getOrderDate(),
                p.getItems().stream().map(i -> new ItemResponse(i.getId(), i.getProduct().getId(),
                        i.getProduct().getName(), i.getQtyOrdered(), i.getQtyReceived(),
                        Math.max(0, i.getQtyOrdered() - i.getQtyReceived()))).toList());
    }
}
