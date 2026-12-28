package com.inventory.inventorytrackingapp.dto.response;

import java.math.BigDecimal;
import java.time.Instant;

/** Profit, revenue, and collection summary over a date range for COMPLETED sales. */
public record SalesReportResponse(
        Instant from,
        Instant to,
        int saleCount,
        long itemsSold,
        BigDecimal grossRevenue,
        BigDecimal discounts,
        BigDecimal netRevenue,
        BigDecimal costOfGoodsSold,
        BigDecimal grossProfit,
        BigDecimal grossMarginPct,
        BigDecimal collectedAmount,
        BigDecimal outstandingAmount,
        BigDecimal refundedAmount) {
}
