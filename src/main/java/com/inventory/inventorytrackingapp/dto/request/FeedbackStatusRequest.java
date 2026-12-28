package com.inventory.inventorytrackingapp.dto.request;

import com.inventory.inventorytrackingapp.data.enums.FeedbackStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record FeedbackStatusRequest(
        @NotNull(message = "Status is required")
        FeedbackStatus status,

        @Size(max = 2000, message = "Reply note must be at most 2000 characters")
        String adminReply
) {
}
