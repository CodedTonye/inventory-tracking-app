package com.inventory.inventorytrackingapp.service;

import com.inventory.inventorytrackingapp.data.enums.NotificationType;
/** Published after a notification is saved; the email sender listens for it. */
public record NotificationCreated(Long businessId, NotificationType type, String message) {
}
