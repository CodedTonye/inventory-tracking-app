package com.inventory.inventorytrackingapp.controller;

import com.inventory.inventorytrackingapp.dto.response.BusinessAnalysisResponse;
import com.inventory.inventorytrackingapp.service.BusinessAnalysisService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/analysis")
public class AnalysisController {

    private final BusinessAnalysisService analysis;

    public AnalysisController(BusinessAnalysisService analysis) {
        this.analysis = analysis;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('OWNER', 'MANAGER')")
    public BusinessAnalysisResponse analyze() {
        return analysis.analyze();
    }
}
