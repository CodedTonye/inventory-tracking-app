package com.inventory.inventorytrackingapp.data.enums;

import java.util.List;
public enum TaskStatus {
    TO_DO, ORDERED, PARTIALLY_RECEIVED, DONE, CANCELLED;

    public static final List<TaskStatus> OPEN = List.of(TO_DO, ORDERED, PARTIALLY_RECEIVED);
}
