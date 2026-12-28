package com.inventory.inventorytrackingapp.service;

import com.inventory.inventorytrackingapp.data.enums.FeedbackType;
import java.time.Instant;

/** Published after a user submits a review, rating, complaint, or suggestion. */
public record FeedbackSubmitted(
        Long feedbackId,
        String businessName,
        String authorName,
        String authorEmail,
        FeedbackType type,
        String category,
        Integer rating,
        String subject,
        String message,
        Instant createdAt
) {
}
