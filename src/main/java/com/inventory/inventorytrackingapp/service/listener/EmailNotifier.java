package com.inventory.inventorytrackingapp.service.listener;

import com.inventory.inventorytrackingapp.config.AppProperties;
import com.inventory.inventorytrackingapp.data.entity.AppUser;
import com.inventory.inventorytrackingapp.data.enums.NotificationType;
import com.inventory.inventorytrackingapp.data.enums.Role;
import com.inventory.inventorytrackingapp.data.repository.UserRepository;
import com.inventory.inventorytrackingapp.service.NotificationCreated;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Emails the owner(s) when an alert is created. It runs after the database transaction
 * has committed and on another thread, so a slow or broken mail server can never block
 * or roll back a sale.
 */
@Component
public class EmailNotifier {

    private static final Logger log = LoggerFactory.getLogger(EmailNotifier.class);

    private final ObjectProvider<JavaMailSender> mailSender;
    private final UserRepository users;
    private final AppProperties props;

    public EmailNotifier(ObjectProvider<JavaMailSender> mailSender, UserRepository users, AppProperties props) {
        this.mailSender = mailSender;
        this.users = users;
        this.props = props;
    }

    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onNotification(NotificationCreated event) {
        if (!props.notifications().emailEnabled()) {
            return;
        }
        JavaMailSender sender = mailSender.getIfAvailable();
        if (sender == null) {
            log.warn("Email alerts are enabled but no mail server is configured");
            return;
        }
        String subject = switch (event.type()) {
            case OUT_OF_STOCK -> "Out of stock alert";
            case EXPIRED -> "Expired product alert";
            case EXPIRING_SOON, EXPIRY -> "Product expiring soon alert";
            default -> "Low stock alert";
        };
        for (AppUser owner : users.findByBusinessIdAndRole(event.businessId(), Role.OWNER)) {
            try {
                SimpleMailMessage message = new SimpleMailMessage();
                message.setFrom(props.notifications().from());
                message.setTo(owner.getEmail());
                message.setSubject(subject);
                message.setText(event.message());
                sender.send(message);
            } catch (MailException ex) {
                log.error("Could not send alert email to {}", owner.getEmail(), ex);
            }
        }
    }
}
