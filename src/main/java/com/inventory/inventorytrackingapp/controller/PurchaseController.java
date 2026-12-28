package com.inventory.inventorytrackingapp.controller;

import com.inventory.inventorytrackingapp.data.enums.PurchaseStatus;
import com.inventory.inventorytrackingapp.dto.request.PaymentRequest;
import com.inventory.inventorytrackingapp.dto.request.PurchaseRequest;
import com.inventory.inventorytrackingapp.dto.request.ReceiveRequest;
import com.inventory.inventorytrackingapp.dto.response.PurchaseResponse;
import com.inventory.inventorytrackingapp.dto.response.PurchaseSummary;
import com.inventory.inventorytrackingapp.dto.response.ReceivablePurchaseResponse;
import com.inventory.inventorytrackingapp.security.Perm;
import com.inventory.inventorytrackingapp.service.PurchaseService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
@RestController
@RequestMapping("/api/purchases")
public class PurchaseController {

    private final PurchaseService service;

    public PurchaseController(PurchaseService service) {
        this.service = service;
    }

    @GetMapping
    @PreAuthorize(Perm.MANAGER_UP)
    public Page<PurchaseSummary> list(
            @RequestParam(required = false) PurchaseStatus status,
            @RequestParam(required = false) Long dealerId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @PageableDefault(size = 20, sort = "id", direction = Sort.Direction.DESC) Pageable pageable) {
        return service.list(status, dealerId, from, to, pageable);
    }

    /** Staff-safe view of ORDERED and PARTIALLY_RECEIVED orders so staff can look up line IDs to receive. */
    @GetMapping("/receivable")
    public List<ReceivablePurchaseResponse> receivable() {
        return service.listReceivable();
    }

    @GetMapping("/{id}")
    @PreAuthorize(Perm.MANAGER_UP)
    public PurchaseResponse get(@PathVariable Long id) {
        return service.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(Perm.MANAGER_UP)
    public PurchaseResponse create(@Valid @RequestBody PurchaseRequest request) {
        return service.create(request);
    }

    @PostMapping("/{id}/place")
    @PreAuthorize(Perm.MANAGER_UP)
    public PurchaseResponse place(@PathVariable Long id) {
        return service.place(id);
    }

    /** Staff may receive stock (they are the ones at the door); everything else on purchases is manager-level. */
    @PostMapping("/{id}/receive")
    public PurchaseResponse receive(@PathVariable Long id, @Valid @RequestBody ReceiveRequest request) {
        return service.receive(id, request);
    }

    @PostMapping("/{id}/payments")
    @PreAuthorize(Perm.MANAGER_UP)
    public PurchaseResponse pay(@PathVariable Long id, @Valid @RequestBody PaymentRequest request) {
        return service.pay(id, request);
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize(Perm.MANAGER_UP)
    public PurchaseResponse cancel(@PathVariable Long id) {
        return service.cancel(id);
    }

    @PostMapping("/{id}/close")
    @PreAuthorize(Perm.MANAGER_UP)
    public PurchaseResponse close(@PathVariable Long id) {
        return service.close(id);
    }
}
