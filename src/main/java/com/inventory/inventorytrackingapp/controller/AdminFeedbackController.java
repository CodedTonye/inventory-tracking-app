package com.inventory.inventorytrackingapp.controller;

import com.inventory.inventorytrackingapp.dto.request.FeedbackStatusRequest;
import com.inventory.inventorytrackingapp.dto.response.AdminFeedbackResponse;
import com.inventory.inventorytrackingapp.dto.response.FeedbackResponse;
import com.inventory.inventorytrackingapp.security.LoginAttemptLimiter;
import com.inventory.inventorytrackingapp.service.FeedbackService;
import jakarta.validation.Valid;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Private developer endpoint for reading all user reviews, ratings, and complaints across businesses
 * and marking items as UNDER_REVIEW or RESOLVED. Disabled (403) unless FEEDBACK_ADMIN_KEY is configured.
 */
@RestController
@RequestMapping("/api/admin/feedback")
public class AdminFeedbackController {

    private static final String LIMIT_KEY = "admin:feedback-key";

    private final FeedbackService feedback;
    private final LoginAttemptLimiter limiter;
    private final String adminKey;

    public AdminFeedbackController(FeedbackService feedback,
                                   LoginAttemptLimiter limiter,
                                   @Value("${app.feedback.admin-key:}") String adminKey) {
        this.feedback = feedback;
        this.limiter = limiter;
        this.adminKey = adminKey == null ? "" : adminKey.trim();
    }

    @GetMapping
    public AdminFeedbackResponse listAll(@RequestHeader(name = "X-Admin-Key", required = false) String providedKey) {
        requireAdminKey(providedKey);
        return feedback.listAllForAdmin();
    }

    @PatchMapping("/{id}/status")
    public FeedbackResponse updateStatus(@PathVariable Long id,
                                         @RequestHeader(name = "X-Admin-Key", required = false) String providedKey,
                                         @Valid @RequestBody FeedbackStatusRequest request) {
        requireAdminKey(providedKey);
        return feedback.updateStatusForAdmin(id, request.status(), request.adminReply());
    }

    private void requireAdminKey(String providedKey) {
        if (adminKey.isBlank()) {
            throw new AccessDeniedException("Admin feedback inbox is not enabled on this server");
        }
        limiter.checkAllowed(LIMIT_KEY);
        byte[] expected = adminKey.getBytes(StandardCharsets.UTF_8);
        byte[] actual = (providedKey == null ? "" : providedKey.trim()).getBytes(StandardCharsets.UTF_8);
        if (!MessageDigest.isEqual(expected, actual)) {
            limiter.recordFailure(LIMIT_KEY);
            throw new AccessDeniedException("Invalid admin key");
        }
        limiter.recordSuccess(LIMIT_KEY);
    }
}
