package com.inventory.inventorytrackingapp.data.enums;

/** What happened. (How it is delivered is the separate Channel enum.) */
public enum NotificationType {
    LOW_STOCK,
    OUT_OF_STOCK,
    EXPIRY,
    EXPIRING_SOON,
    EXPIRED,
    TASK_DUE,
    TASK_OVERDUE
}
