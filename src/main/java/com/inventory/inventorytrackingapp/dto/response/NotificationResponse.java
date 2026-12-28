package com.inventory.inventorytrackingapp.dto.response;

import com.inventory.inventorytrackingapp.data.entity.Notification;
import com.inventory.inventorytrackingapp.data.enums.NotificationType;
import java.time.Instant;
public record NotificationResponse(Long id, NotificationType type, String message, Long productId,
                                   boolean seen, Instant createdAt) {

    public static NotificationResponse from(Notification n) {
        return new NotificationResponse(n.getId(), n.getType(), n.getMessage(), n.getProductId(),
                n.isSeen(), n.getCreatedAt());
    }
}
