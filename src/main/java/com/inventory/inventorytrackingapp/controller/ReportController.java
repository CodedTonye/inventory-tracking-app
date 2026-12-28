package com.inventory.inventorytrackingapp.controller;

import com.inventory.inventorytrackingapp.data.enums.MovementType;
import com.inventory.inventorytrackingapp.dto.response.SalesReportResponse;
import com.inventory.inventorytrackingapp.security.Perm;
import com.inventory.inventorytrackingapp.service.PdfExportService;
import com.inventory.inventorytrackingapp.service.ReportService;
import java.time.Instant;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/reports")
@PreAuthorize(Perm.MANAGER_UP)
public class ReportController {

    private final ReportService service;
    private final PdfExportService pdf;

    public ReportController(ReportService service, PdfExportService pdf) {
        this.service = service;
        this.pdf = pdf;
    }

    @GetMapping("/sales")
    public SalesReportResponse sales(@RequestParam(required = false) Instant from,
                                     @RequestParam(required = false) Instant to) {
        return service.salesSummary(from, to);
    }

    @GetMapping(value = "/inventory/pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> exportInventoryPdf() {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"inventory-report.pdf\"")
                .body(pdf.exportInventoryPdf());
    }

    @GetMapping(value = "/movements/pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> exportMovementsPdf(@RequestParam(required = false) Long productId,
                                                     @RequestParam(required = false) MovementType type,
                                                     @RequestParam(required = false) Instant from,
                                                     @RequestParam(required = false) Instant to) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"stock-ledger.pdf\"")
                .body(pdf.exportMovementsPdf(productId, type, from, to));
    }

    @GetMapping(value = "/inventory/export", produces = "text/csv")
    public ResponseEntity<String> exportInventory() {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"inventory.csv\"")
                .body(service.exportInventoryCsv());
    }

    @GetMapping(value = "/movements/export", produces = "text/csv")
    public ResponseEntity<String> exportMovements(@RequestParam(required = false) Long productId,
                                                  @RequestParam(required = false) MovementType type,
                                                  @RequestParam(required = false) Instant from,
                                                  @RequestParam(required = false) Instant to) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"stock-movements.csv\"")
                .body(service.exportMovementsCsv(productId, type, from, to));
    }
}
