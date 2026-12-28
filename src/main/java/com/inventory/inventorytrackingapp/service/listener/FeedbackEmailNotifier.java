package com.inventory.inventorytrackingapp.service.listener;

import com.inventory.inventorytrackingapp.config.AppProperties;
import com.inventory.inventorytrackingapp.service.FeedbackSubmitted;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Forwards submitted reviews, ratings, and complaints to the developer's configured inbox email.
 * Runs asynchronously after DB commit so mail server issues never affect the user's submission.
 */
@Component
public class FeedbackEmailNotifier {

    private static final Logger log = LoggerFactory.getLogger(FeedbackEmailNotifier.class);

    private final ObjectProvider<JavaMailSender> mailSender;
    private final AppProperties props;
    private final String inboxEmail;

    public FeedbackEmailNotifier(ObjectProvider<JavaMailSender> mailSender,
                                 AppProperties props,
                                 @Value("${app.feedback.inbox-email:}") String inboxEmail) {
        this.mailSender = mailSender;
        this.props = props;
        this.inboxEmail = inboxEmail == null ? "" : inboxEmail.trim();
    }

    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onFeedbackSubmitted(FeedbackSubmitted event) {
        if (inboxEmail.isBlank()) {
            return;
        }
        JavaMailSender sender = mailSender.getIfAvailable();
        if (sender == null) {
            log.warn("FEEDBACK_INBOX_EMAIL is set but no SMTP mail server is configured");
            return;
        }
        try {
            SimpleMailMessage mail = new SimpleMailMessage();
            mail.setFrom(props.notifications().from());
            mail.setTo(inboxEmail);
            if (event.authorEmail() != null && !event.authorEmail().isBlank()) {
                mail.setReplyTo(event.authorEmail());
            }
            String stars = event.rating() != null ? " [" + event.rating() + "/5 ★]" : "";
            mail.setSubject("[Inventory App " + event.type().name() + "]" + stars + " " + event.subject());
            mail.setText("""
                    New user feedback submitted via "Help us build better":

                    Type:      %s
                    Rating:    %s
                    Category:  %s
                    Business:  %s
                    From:      %s <%s>
                    Subject:   %s

                    Message:
                    %s
                    """.formatted(
                    event.type().name(),
                    event.rating() != null ? event.rating() + " / 5" : "Not rated",
                    event.category() != null ? event.category() : "General",
                    event.businessName(),
                    event.authorName(),
                    event.authorEmail() != null ? event.authorEmail() : "unknown",
                    event.subject(),
                    event.message()
            ));
            sender.send(mail);
        } catch (MailException ex) {
            log.error("Could not forward feedback #{} to {}", event.feedbackId(), inboxEmail, ex);
        }
    }
}
