package com.inventory.inventorytrackingapp.dto.response;

import com.inventory.inventorytrackingapp.data.entity.Feedback;
import com.inventory.inventorytrackingapp.data.enums.FeedbackStatus;
import com.inventory.inventorytrackingapp.data.enums.FeedbackType;
import java.time.Instant;
import java.util.List;

public record AdminFeedbackResponse(
        long totalCount,
        Double averageRating,
        long openComplaints,
        List<Item> items
) {
    public record Item(
            Long id,
            Long businessId,
            String businessName,
            String authorName,
            String authorEmail,
            FeedbackType type,
            String category,
            Integer rating,
            String subject,
            String message,
            FeedbackStatus status,
            String adminReply,
            Instant repliedAt,
            Instant createdAt
    ) {
        public static Item from(Feedback f, String businessName, String authorEmail) {
            return new Item(
                    f.getId(),
                    f.getBusinessId(),
                    businessName,
                    f.getAuthorName(),
                    authorEmail,
                    f.getType(),
                    f.getCategory(),
                    f.getRating(),
                    f.getSubject(),
                    f.getMessage(),
                    f.getStatus(),
                    f.getAdminReply(),
                    f.getRepliedAt(),
                    f.getCreatedAt()
            );
        }
    }
}
