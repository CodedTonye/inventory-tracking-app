package com.inventory.inventorytrackingapp.service.scheduler;

import com.inventory.inventorytrackingapp.service.AlertService;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class LowStockScheduler {

    private final AlertService alertService;

    public LowStockScheduler(AlertService alertService) {
        this.alertService = alertService;
    }

    @Scheduled(cron = "${app.alerts.cron}", zone = "${app.alerts.zone}")
    public void dailyCheck() {
        alertService.runDailyCheck();
    }
}
