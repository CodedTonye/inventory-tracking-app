package com.inventory.inventorytrackingapp.controller;

import com.inventory.inventorytrackingapp.data.enums.MovementType;
import com.inventory.inventorytrackingapp.dto.request.AdjustmentRequest;
import com.inventory.inventorytrackingapp.dto.response.MovementResponse;
import com.inventory.inventorytrackingapp.security.Perm;
import com.inventory.inventorytrackingapp.service.InventoryService;
import jakarta.validation.Valid;
import java.time.Instant;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
@RestController
@RequestMapping("/api/stock")
public class StockController {

    private final InventoryService inventory;

    public StockController(InventoryService inventory) {
        this.inventory = inventory;
    }

    @PostMapping("/adjustments")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(Perm.MANAGER_UP)
    public MovementResponse adjust(@Valid @RequestBody AdjustmentRequest request) {
        return inventory.adjust(request);
    }

    @GetMapping("/movements")
    public Page<MovementResponse> movements(@RequestParam(required = false) Long productId,
                                            @RequestParam(required = false) MovementType type,
                                            @RequestParam(required = false) Instant from,
                                            @RequestParam(required = false) Instant to,
                                            @PageableDefault(size = 20) Pageable pageable) {
        return inventory.history(productId, type, from, to, pageable);
    }
}
