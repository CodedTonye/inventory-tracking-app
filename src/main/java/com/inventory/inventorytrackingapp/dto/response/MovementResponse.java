package com.inventory.inventorytrackingapp.dto.response;

import com.inventory.inventorytrackingapp.data.entity.StockMovement;
import com.inventory.inventorytrackingapp.data.enums.MovementType;
import java.time.Instant;
public record MovementResponse(Long id, Long productId, MovementType type, int quantityChange, int quantityAfter,
                               String referenceType, Long referenceId, String reason, Long createdBy,
                               Instant createdAt) {

    public static MovementResponse from(StockMovement m) {
        return new MovementResponse(m.getId(), m.getProductId(), m.getType(), m.getQuantityChange(),
                m.getQuantityAfter(), m.getReferenceType(), m.getReferenceId(), m.getReason(), m.getCreatedBy(),
                m.getCreatedAt());
    }
}
