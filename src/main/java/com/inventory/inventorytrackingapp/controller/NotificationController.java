package com.inventory.inventorytrackingapp.controller;

import com.inventory.inventorytrackingapp.dto.response.NotificationResponse;
import com.inventory.inventorytrackingapp.service.NotificationService;
import java.util.Map;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final NotificationService service;

    public NotificationController(NotificationService service) {
        this.service = service;
    }

    @GetMapping
    public Page<NotificationResponse> list(@RequestParam(defaultValue = "false") boolean unseenOnly,
                                           @PageableDefault(size = 20) Pageable pageable) {
        return service.list(unseenOnly, pageable);
    }

    @GetMapping("/unseen-count")
    public Map<String, Long> unseenCount() {
        return Map.of("count", service.unseenCount());
    }

    @PostMapping("/{id}/seen")
    public NotificationResponse markSeen(@PathVariable Long id) {
        return service.markSeen(id);
    }

    @PostMapping("/seen-all")
    public Map<String, Integer> markAllSeen() {
        return Map.of("updated", service.markAllSeen());
    }
}
