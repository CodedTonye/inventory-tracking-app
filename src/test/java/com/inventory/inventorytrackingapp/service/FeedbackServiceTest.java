package com.inventory.inventorytrackingapp.service;

import static com.inventory.inventorytrackingapp.TestData.user;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.inventory.inventorytrackingapp.data.entity.AppUser;
import com.inventory.inventorytrackingapp.data.entity.Business;
import com.inventory.inventorytrackingapp.data.entity.Feedback;
import com.inventory.inventorytrackingapp.data.enums.FeedbackStatus;
import com.inventory.inventorytrackingapp.data.enums.FeedbackType;
import com.inventory.inventorytrackingapp.data.enums.Role;
import com.inventory.inventorytrackingapp.data.repository.BusinessRepository;
import com.inventory.inventorytrackingapp.data.repository.FeedbackRepository;
import com.inventory.inventorytrackingapp.data.repository.UserRepository;
import com.inventory.inventorytrackingapp.dto.request.FeedbackRequest;
import com.inventory.inventorytrackingapp.dto.response.AdminFeedbackResponse;
import com.inventory.inventorytrackingapp.dto.response.FeedbackResponse;
import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.context.ApplicationEventPublisher;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class FeedbackServiceTest {

    @Mock FeedbackRepository feedbackRepo;
    @Mock UserRepository users;
    @Mock BusinessRepository businesses;
    @Mock CurrentUser currentUser;
    @Mock ApplicationEventPublisher events;
    @InjectMocks FeedbackService service;

    @BeforeEach
    void setUp() {
        when(currentUser.businessId()).thenReturn(1L);
        Business biz = new Business();
        biz.setName("Pereowei Mart");
        when(businesses.findById(1L)).thenReturn(Optional.of(biz));
    }

    @Test
    void submitReviewStoresRatingAndAuthor() {
        when(currentUser.userId()).thenReturn(7L);
        AppUser owner = user(7L, Role.OWNER, true);
        owner.setName("Tariere Ebiware");
        owner.setEmail("tariere@pereowei.ng");
        when(users.findById(7L)).thenReturn(Optional.of(owner));
        when(feedbackRepo.save(any(Feedback.class))).thenAnswer(inv -> inv.getArgument(0));

        FeedbackResponse res = service.submit(new FeedbackRequest(
                FeedbackType.REVIEW, "Sales Counter", 5, "Fast checkout", "Really easy to ring up sales and print receipts."));

        assertThat(res.type()).isEqualTo(FeedbackType.REVIEW);
        assertThat(res.rating()).isEqualTo(5);
        assertThat(res.authorName()).isEqualTo("Tariere Ebiware");
        assertThat(res.status()).isEqualTo(FeedbackStatus.RECEIVED);
    }

    @Test
    void submitReviewWithoutRatingIsRejected() {
        assertThatThrownBy(() -> service.submit(new FeedbackRequest(
                FeedbackType.REVIEW, "General", null, "Missing stars", "Forgot to choose a star rating here.")))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("star rating");
    }

    @Test
    void submitComplaintWorksWithoutRating() {
        when(currentUser.userId()).thenReturn(8L);
        when(users.findById(8L)).thenReturn(Optional.empty());
        when(feedbackRepo.save(any(Feedback.class))).thenAnswer(inv -> inv.getArgument(0));

        FeedbackResponse res = service.submit(new FeedbackRequest(
                FeedbackType.COMPLAINT, "Reports & PDF", null, "Slow PDF export", "Exporting a large report took several seconds on mobile."));

        assertThat(res.type()).isEqualTo(FeedbackType.COMPLAINT);
        assertThat(res.rating()).isNull();
        assertThat(res.authorName()).isEqualTo("Team Member");
    }

    @Test
    void listOnlyQueriesCurrentBusiness() {
        Feedback f = new Feedback();
        f.setBusinessId(1L);
        f.setAuthorName("Boma Diepreye");
        f.setType(FeedbackType.SUGGESTION);
        f.setSubject("Barcode beep");
        f.setMessage("Add a soft sound when a product label is scanned.");
        when(feedbackRepo.findByBusinessIdOrderByCreatedAtDesc(1L)).thenReturn(List.of(f));

        List<FeedbackResponse> list = service.list();
        assertThat(list).hasSize(1);
        assertThat(list.get(0).subject()).isEqualTo("Barcode beep");
    }

    @Test
    void adminInboxAggregatesRatingsAndUpdatesStatus() {
        Feedback review = new Feedback();
        review.setBusinessId(1L);
        review.setUserId(7L);
        review.setAuthorName("Tariere Ebiware");
        review.setType(FeedbackType.REVIEW);
        review.setRating(5);
        review.setSubject("Great app");
        review.setMessage("Everything runs fast and smoothly.");

        Feedback complaint = new Feedback();
        complaint.setBusinessId(2L);
        complaint.setUserId(9L);
        complaint.setAuthorName("Boma Diepreye");
        complaint.setType(FeedbackType.COMPLAINT);
        complaint.setSubject("Mobile spacing");
        complaint.setMessage("Button is tight on small screens.");

        when(feedbackRepo.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(review, complaint));
        when(feedbackRepo.findById(50L)).thenReturn(Optional.of(complaint));

        AdminFeedbackResponse inbox = service.listAllForAdmin();
        assertThat(inbox.totalCount()).isEqualTo(2);
        assertThat(inbox.averageRating()).isEqualTo(5.0);
        assertThat(inbox.openComplaints()).isEqualTo(1);

        FeedbackResponse updated = service.updateStatusForAdmin(50L, FeedbackStatus.RESOLVED, "Fixed in today's update!");
        assertThat(updated.status()).isEqualTo(FeedbackStatus.RESOLVED);
        assertThat(updated.adminReply()).isEqualTo("Fixed in today's update!");
        assertThat(updated.repliedAt()).isNotNull();

        // Updating status with null reply preserves the existing admin reply note
        FeedbackResponse preserved = service.updateStatusForAdmin(50L, FeedbackStatus.UNDER_REVIEW, null);
        assertThat(preserved.adminReply()).isEqualTo("Fixed in today's update!");
    }
}
