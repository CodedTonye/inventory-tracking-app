package com.inventory.inventorytrackingapp.service;

import com.inventory.inventorytrackingapp.util.Pages;
import org.springframework.data.domain.Sort;
import java.util.Set;
import com.inventory.inventorytrackingapp.data.entity.Notification;
import com.inventory.inventorytrackingapp.data.enums.NotificationType;
import com.inventory.inventorytrackingapp.data.repository.NotificationRepository;
import com.inventory.inventorytrackingapp.dto.response.NotificationResponse;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
@Service
@Transactional(readOnly = true)
public class NotificationService {

    private final NotificationRepository notifications;
    private final ApplicationEventPublisher events;
    private final CurrentUser currentUser;

    public NotificationService(NotificationRepository notifications, ApplicationEventPublisher events,
                               CurrentUser currentUser) {
        this.notifications = notifications;
        this.events = events;
        this.currentUser = currentUser;
    }

    /** Called by the alert rules (also from the scheduler), so it must not use CurrentUser. */
    @Transactional
    public Notification create(Long businessId, Long productId, NotificationType type, String message) {
        Notification n = new Notification();
        n.setBusinessId(businessId);
        n.setProductId(productId);
        n.setType(type);
        n.setMessage(message);
        notifications.save(n);
        events.publishEvent(new NotificationCreated(businessId, type, message));
        return n;
    }

    public Page<NotificationResponse> list(boolean unseenOnly, Pageable requested) {
        Long bid = currentUser.businessId();
        Pageable pageable = Pages.restrict(requested, Set.of(), Sort.unsorted());   // newest first, set by the query
        Page<Notification> page = unseenOnly
                ? notifications.findByBusinessIdAndSeenFalseOrderByIdDesc(bid, pageable)
                : notifications.findByBusinessIdOrderByIdDesc(bid, pageable);
        return page.map(NotificationResponse::from);
    }

    public long unseenCount() {
        return notifications.countByBusinessIdAndSeenFalse(currentUser.businessId());
    }

    @Transactional
    public NotificationResponse markSeen(Long id) {
        Notification n = notifications.findByIdAndBusinessId(id, currentUser.businessId())
                .orElseThrow(() -> new NotFoundException("Notification", id));
        n.setSeen(true);
        return NotificationResponse.from(n);
    }

    @Transactional
    public int markAllSeen() {
        return notifications.markAllSeen(currentUser.businessId());
    }
}
