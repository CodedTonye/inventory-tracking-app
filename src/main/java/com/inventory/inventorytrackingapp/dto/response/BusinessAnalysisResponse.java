package com.inventory.inventorytrackingapp.dto.response;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/** Business health analysis and prioritized advisory insights scoped to one tenant. */
public record BusinessAnalysisResponse(
        Instant generatedAt,
        String businessName,
        String currency,
        int healthScore,
        String rating,
        String headline,
        String summary,
        BigDecimal revenueLast30Days,
        BigDecimal revenuePrevious30Days,
        BigDecimal revenueGrowthPct,
        BigDecimal grossProfitLast30Days,
        BigDecimal grossMarginPct,
        long salesCountLast30Days,
        long unitsSoldLast30Days,
        BigDecimal stockValue,
        BigDecimal expiringStockValue,
        long activeSkuCount,
        long lowStockSkuCount,
        long outOfStockSkuCount,
        long expiringSkuCount,
        BigDecimal customerReceivables,
        BigDecimal dealerPayables,
        BigDecimal collectionRatePct,
        List<TopProductMetric> topProducts,
        List<AdviceItem> advice
) {
    public record TopProductMetric(
            Long productId,
            String productName,
            long unitsSold,
            BigDecimal revenue,
            BigDecimal profit
    ) {}

    public record AdviceItem(
            String priority,
            String category,
            String title,
            String detail,
            String actionLabel,
            String actionPath
    ) {}
}
