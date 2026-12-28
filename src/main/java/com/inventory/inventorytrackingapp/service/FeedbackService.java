package com.inventory.inventorytrackingapp.service;

import com.inventory.inventorytrackingapp.data.entity.AppUser;
import com.inventory.inventorytrackingapp.data.entity.Business;
import com.inventory.inventorytrackingapp.data.entity.Feedback;
import com.inventory.inventorytrackingapp.data.enums.FeedbackStatus;
import com.inventory.inventorytrackingapp.data.enums.FeedbackType;
import com.inventory.inventorytrackingapp.data.repository.BusinessRepository;
import com.inventory.inventorytrackingapp.data.repository.FeedbackRepository;
import com.inventory.inventorytrackingapp.data.repository.UserRepository;
import com.inventory.inventorytrackingapp.dto.request.FeedbackRequest;
import com.inventory.inventorytrackingapp.dto.response.AdminFeedbackResponse;
import com.inventory.inventorytrackingapp.dto.response.FeedbackResponse;
import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class FeedbackService {

    private final FeedbackRepository feedbackRepo;
    private final UserRepository users;
    private final BusinessRepository businesses;
    private final CurrentUser currentUser;
    private final ApplicationEventPublisher events;

    public FeedbackService(FeedbackRepository feedbackRepo,
                           UserRepository users,
                           BusinessRepository businesses,
                           CurrentUser currentUser,
                           ApplicationEventPublisher events) {
        this.feedbackRepo = feedbackRepo;
        this.users = users;
        this.businesses = businesses;
        this.currentUser = currentUser;
        this.events = events;
    }

    public List<FeedbackResponse> list() {
        return feedbackRepo.findByBusinessIdOrderByCreatedAtDesc(currentUser.businessId())
                .stream()
                .map(FeedbackResponse::from)
                .toList();
    }

    @Transactional
    public FeedbackResponse submit(FeedbackRequest request) {
        if (request.type() == FeedbackType.REVIEW && request.rating() == null) {
            throw new BusinessRuleException("Please select a 1 to 5 star rating for your review");
        }
        Long bid = currentUser.businessId();
        Long uid = currentUser.userId();
        AppUser author = users.findById(uid).orElse(null);
        String authorName = author != null ? author.getName() : "Team Member";
        String authorEmail = author != null ? author.getEmail() : null;
        String businessName = businesses.findById(bid).map(Business::getName).orElse("Business #" + bid);

        Feedback entity = new Feedback();
        entity.setBusinessId(bid);
        entity.setUserId(uid);
        entity.setAuthorName(authorName);
        entity.setType(request.type());
        entity.setCategory(request.category() == null || request.category().isBlank() ? null : request.category().trim());
        entity.setRating(request.rating());
        entity.setSubject(request.subject().trim());
        entity.setMessage(request.message().trim());
        entity.setStatus(FeedbackStatus.RECEIVED);
        feedbackRepo.save(entity);

        events.publishEvent(new FeedbackSubmitted(
                entity.getId(),
                businessName,
                authorName,
                authorEmail,
                entity.getType(),
                entity.getCategory(),
                entity.getRating(),
                entity.getSubject(),
                entity.getMessage(),
                entity.getCreatedAt()
        ));
        return FeedbackResponse.from(entity);
    }

    /** Developer-only cross-tenant inbox view (gated by AdminFeedbackController's X-Admin-Key check). */
    public AdminFeedbackResponse listAllForAdmin() {
        List<Feedback> all = feedbackRepo.findAllByOrderByCreatedAtDesc();
        Set<Long> businessIds = all.stream().map(Feedback::getBusinessId).collect(Collectors.toSet());
        Set<Long> userIds = all.stream().map(Feedback::getUserId).collect(Collectors.toSet());

        Map<Long, String> businessNames = businessIds.isEmpty()
                ? Map.of()
                : businesses.findAllById(businessIds).stream()
                        .collect(Collectors.toMap(Business::getId, Business::getName, (a, b) -> a));
        Map<Long, String> userEmails = userIds.isEmpty()
                ? Map.of()
                : users.findAllById(userIds).stream()
                        .collect(Collectors.toMap(AppUser::getId, AppUser::getEmail, (a, b) -> a));

        List<AdminFeedbackResponse.Item> items = all.stream()
                .map(f -> AdminFeedbackResponse.Item.from(
                        f,
                        businessNames.getOrDefault(f.getBusinessId(), "Business #" + f.getBusinessId()),
                        userEmails.get(f.getUserId())
                ))
                .toList();

        List<Integer> ratings = all.stream().map(Feedback::getRating).filter(r -> r != null).toList();
        Double avg = ratings.isEmpty()
                ? null
                : Math.round(ratings.stream().mapToInt(Integer::intValue).average().orElse(0.0) * 10.0) / 10.0;
        long openComplaints = all.stream()
                .filter(f -> f.getType() == FeedbackType.COMPLAINT && f.getStatus() != FeedbackStatus.RESOLVED)
                .count();

        return new AdminFeedbackResponse(all.size(), avg, openComplaints, items);
    }

    @Transactional
    public FeedbackResponse updateStatusForAdmin(Long id, FeedbackStatus status, String adminReply) {
        Feedback entity = feedbackRepo.findById(id)
                .orElseThrow(() -> new NotFoundException("Feedback", id));
        entity.setStatus(status);
        if (adminReply != null) {
            String trimmed = adminReply.trim();
            if (trimmed.isEmpty()) {
                entity.setAdminReply(null);
                entity.setRepliedAt(null);
            } else {
                entity.setAdminReply(trimmed);
                entity.setRepliedAt(Instant.now());
            }
        }
        return FeedbackResponse.from(entity);
    }
}
