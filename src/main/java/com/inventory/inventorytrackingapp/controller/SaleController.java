package com.inventory.inventorytrackingapp.controller;

import com.inventory.inventorytrackingapp.data.enums.SaleStatus;
import com.inventory.inventorytrackingapp.dto.request.PaymentRequest;
import com.inventory.inventorytrackingapp.dto.request.ReturnRequest;
import com.inventory.inventorytrackingapp.dto.request.SaleRequest;
import com.inventory.inventorytrackingapp.dto.request.VoidRequest;
import com.inventory.inventorytrackingapp.dto.response.SaleResponse;
import com.inventory.inventorytrackingapp.dto.response.SaleSummary;
import com.inventory.inventorytrackingapp.security.Perm;
import com.inventory.inventorytrackingapp.service.PdfExportService;
import com.inventory.inventorytrackingapp.service.SaleService;
import jakarta.validation.Valid;
import java.time.Instant;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
@RestController
@RequestMapping("/api/sales")
public class SaleController {

    private final SaleService service;
    private final PdfExportService pdf;

    public SaleController(SaleService service, PdfExportService pdf) {
        this.service = service;
        this.pdf = pdf;
    }

    @GetMapping
    public Page<SaleSummary> list(
            @RequestParam(required = false) SaleStatus status,
            @RequestParam(required = false) Instant from,
            @RequestParam(required = false) Instant to,
            @RequestParam(required = false) String customer,
            @PageableDefault(size = 20, sort = "id", direction = Sort.Direction.DESC) Pageable pageable) {
        return service.list(status, from, to, customer, pageable);
    }

    @GetMapping("/{id}")
    public SaleResponse get(@PathVariable Long id) {
        return service.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public SaleResponse checkout(@RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
                                 @Valid @RequestBody SaleRequest request) {
        return service.checkout(request, idempotencyKey);
    }

    @PostMapping("/{id}/payments")
    public SaleResponse pay(@PathVariable Long id, @Valid @RequestBody PaymentRequest request) {
        return service.pay(id, request);
    }

    @PostMapping("/{id}/void")
    @PreAuthorize(Perm.MANAGER_UP)
    public SaleResponse voidSale(@PathVariable Long id, @Valid @RequestBody VoidRequest request) {
        return service.voidSale(id, request.reason());
    }

    @PostMapping("/{id}/return")
    @PreAuthorize(Perm.MANAGER_UP)
    public SaleResponse returnItems(@PathVariable Long id, @Valid @RequestBody ReturnRequest request) {
        return service.returnItems(id, request);
    }

    /** Downloads a branded PDF receipt with business header, buyer, products/units, discount, and payments. */
    @GetMapping(value = "/{id}/receipt", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> receipt(@PathVariable Long id) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"receipt-" + id + ".pdf\"")
                .body(pdf.exportSaleReceiptPdf(id));
    }
}
