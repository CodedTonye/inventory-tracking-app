package com.inventory.inventorytrackingapp.controller;

import com.inventory.inventorytrackingapp.dto.request.SettingsRequest;
import com.inventory.inventorytrackingapp.dto.response.SettingsResponse;
import com.inventory.inventorytrackingapp.security.Perm;
import com.inventory.inventorytrackingapp.service.SettingsService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
@RestController
@RequestMapping("/api/settings")
public class SettingsController {

    private final SettingsService service;

    public SettingsController(SettingsService service) {
        this.service = service;
    }

    @GetMapping
    public SettingsResponse get() {
        return service.get();
    }

    @PutMapping
    @PreAuthorize(Perm.OWNER)
    public SettingsResponse update(@Valid @RequestBody SettingsRequest request) {
        return service.update(request);
    }
}
