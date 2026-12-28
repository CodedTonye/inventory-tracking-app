package com.inventory.inventorytrackingapp.data.enums;

import java.util.List;
public enum PurchaseStatus {
    DRAFT, ORDERED, PARTIALLY_RECEIVED, RECEIVED, CANCELLED;

    /** Statuses in which we owe the dealer money (a draft or cancelled order is not a debt). */
    public static final List<PurchaseStatus> OWING = List.of(ORDERED, PARTIALLY_RECEIVED, RECEIVED);
}
