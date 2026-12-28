package com.inventory.inventorytrackingapp.dto.response;

import com.inventory.inventorytrackingapp.data.entity.Feedback;
import com.inventory.inventorytrackingapp.data.enums.FeedbackStatus;
import com.inventory.inventorytrackingapp.data.enums.FeedbackType;
import java.time.Instant;

public record FeedbackResponse(
        Long id,
        FeedbackType type,
        String category,
        Integer rating,
        String subject,
        String message,
        String authorName,
        FeedbackStatus status,
        String adminReply,
        Instant repliedAt,
        Instant createdAt
) {
    public static FeedbackResponse from(Feedback f) {
        return new FeedbackResponse(
                f.getId(),
                f.getType(),
                f.getCategory(),
                f.getRating(),
                f.getSubject(),
                f.getMessage(),
                f.getAuthorName(),
                f.getStatus(),
                f.getAdminReply(),
                f.getRepliedAt(),
                f.getCreatedAt()
        );
    }
}
