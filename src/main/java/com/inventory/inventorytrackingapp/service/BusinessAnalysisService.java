package com.inventory.inventorytrackingapp.service;

import com.inventory.inventorytrackingapp.data.entity.Business;
import com.inventory.inventorytrackingapp.data.entity.Product;
import com.inventory.inventorytrackingapp.data.entity.Sale;
import com.inventory.inventorytrackingapp.data.entity.SaleItem;
import com.inventory.inventorytrackingapp.data.enums.PurchaseStatus;
import com.inventory.inventorytrackingapp.data.repository.BusinessRepository;
import com.inventory.inventorytrackingapp.data.repository.ProductRepository;
import com.inventory.inventorytrackingapp.data.repository.PurchaseRepository;
import com.inventory.inventorytrackingapp.data.repository.SaleRepository;
import com.inventory.inventorytrackingapp.dto.response.BusinessAnalysisResponse;
import com.inventory.inventorytrackingapp.dto.response.BusinessAnalysisResponse.AdviceItem;
import com.inventory.inventorytrackingapp.dto.response.BusinessAnalysisResponse.TopProductMetric;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Generates an on-server AI-style business health breakdown and actionable advice
 * from live sales, stock, expiry, and cashflow data. Strictly tenant-isolated and
 * privacy-safe (no business data leaves your database).
 */
@Service
@Transactional(readOnly = true)
public class BusinessAnalysisService {

    private final BusinessRepository businesses;
    private final ProductRepository products;
    private final SaleRepository sales;
    private final PurchaseRepository purchases;
    private final CurrentUser currentUser;

    public BusinessAnalysisService(BusinessRepository businesses, ProductRepository products,
                                   SaleRepository sales, PurchaseRepository purchases,
                                   CurrentUser currentUser) {
        this.businesses = businesses;
        this.products = products;
        this.sales = sales;
        this.purchases = purchases;
        this.currentUser = currentUser;
    }

    public BusinessAnalysisResponse analyze() {
        Long bid = currentUser.businessId();
        Business business = businesses.findById(bid).orElseThrow(() -> new NotFoundException("Business", bid));
        ZoneId zone = ZoneId.of(business.getTimezone());
        LocalDate today = LocalDate.now(zone);
        BigDecimal defaultPct = business.getDefaultLowStockPct();

        Instant end = today.plusDays(1).atStartOfDay(zone).toInstant();
        Instant start30 = today.minusDays(29).atStartOfDay(zone).toInstant();
        Instant prevStart30 = today.minusDays(59).atStartOfDay(zone).toInstant();

        List<Sale> recentSales = sales.findCompletedWithItemsInRange(bid, start30, end);
        BigDecimal prevRevenue = orZero(sales.sumTotal(bid, prevStart30, start30));
        List<Product> activeProducts = products.findByBusinessIdAndActiveTrueOrderByName(bid);
        BigDecimal customerReceivables = orZero(sales.outstandingTotal(bid));
        BigDecimal dealerPayables = orZero(purchases.outstandingTotal(bid, PurchaseStatus.OWING));

        // 1. Sales & profitability over last 30 days
        BigDecimal revenue30 = BigDecimal.ZERO;
        BigDecimal cogs30 = BigDecimal.ZERO;
        BigDecimal collected30 = BigDecimal.ZERO;
        long unitsSold30 = 0;
        Map<Long, ProductAccumulator> byProduct = new HashMap<>();

        for (Sale s : recentSales) {
            revenue30 = revenue30.add(s.getTotal());
            collected30 = collected30.add(s.getAmountPaid());
            for (SaleItem item : s.getItems()) {
                int netQty = Math.max(0, item.getQuantity() - item.getQtyReturned());
                if (netQty == 0) continue;
                unitsSold30 += netQty;
                BigDecimal lineRev = item.getUnitPrice().multiply(BigDecimal.valueOf(netQty));
                BigDecimal lineCost = item.getUnitCost().multiply(BigDecimal.valueOf(netQty));
                cogs30 = cogs30.add(lineCost);
                byProduct.computeIfAbsent(item.getProductId(), id -> new ProductAccumulator(id, item.getProductName()))
                        .add(netQty, lineRev, lineRev.subtract(lineCost));
            }
        }

        BigDecimal grossProfit30 = revenue30.subtract(cogs30);
        BigDecimal marginPct = pct(grossProfit30, revenue30);
        BigDecimal collectionRatePct = revenue30.signum() > 0 ? pct(collected30, revenue30) : new BigDecimal("100.00");
        BigDecimal growthPct = prevRevenue.signum() > 0
                ? pct(revenue30.subtract(prevRevenue), prevRevenue)
                : (revenue30.signum() > 0 ? new BigDecimal("100.00") : BigDecimal.ZERO);

        // 2. Inventory health & 1-year expiry risk
        BigDecimal stockValue = BigDecimal.ZERO;
        BigDecimal expiringStockValue = BigDecimal.ZERO;
        long lowStockCount = 0;
        long outOfStockCount = 0;
        long expiringCount = 0;
        long expiredCount = 0;

        for (Product p : activeProducts) {
            BigDecimal val = p.getCostPrice().multiply(BigDecimal.valueOf(p.getQuantityOnHand()));
            stockValue = stockValue.add(val);
            if (p.getQuantityOnHand() == 0) outOfStockCount++;
            if (p.isLowStock(defaultPct)) lowStockCount++;
            if (p.isExpired(today)) {
                expiredCount++;
                expiringCount++;
                expiringStockValue = expiringStockValue.add(val);
            } else if (p.isExpiringSoon(today)) {
                expiringCount++;
                expiringStockValue = expiringStockValue.add(val);
            }
        }

        // 3. Top performing products (up to 5)
        List<TopProductMetric> topProducts = byProduct.values().stream()
                .sorted(Comparator.comparing((ProductAccumulator a) -> a.revenue).reversed())
                .limit(5)
                .map(a -> new TopProductMetric(a.productId, a.name, a.units, a.revenue, a.profit))
                .toList();

        // 4. Composite Health Score (0 - 100)
        int score = computeHealthScore(
                activeProducts.size(), outOfStockCount, lowStockCount, expiringCount, expiredCount,
                revenue30, marginPct, collectionRatePct, growthPct);
        String rating = score >= 80 ? "THRIVING" : score >= 62 ? "STABLE" : score >= 45 ? "NEEDS_ATTENTION" : "AT_RISK";

        // 5. Prioritized, concrete business advice
        List<AdviceItem> advice = buildAdvice(
                activeProducts.size(), outOfStockCount, lowStockCount, expiringCount, expiredCount,
                expiringStockValue, revenue30, prevRevenue, growthPct, marginPct, defaultPct,
                customerReceivables, dealerPayables, collectionRatePct, topProducts);

        String headline = buildHeadline(rating, revenue30, marginPct, outOfStockCount, expiringCount);
        String summary = buildSummary(business.getName(), recentSales.size(), revenue30, grossProfit30,
                marginPct, stockValue, expiringCount, expiringStockValue, customerReceivables);

        return new BusinessAnalysisResponse(
                Instant.now(),
                business.getName(),
                business.getCurrency(),
                score,
                rating,
                headline,
                summary,
                revenue30,
                prevRevenue,
                growthPct,
                grossProfit30,
                marginPct,
                recentSales.size(),
                unitsSold30,
                stockValue,
                expiringStockValue,
                activeProducts.size(),
                lowStockCount,
                outOfStockCount,
                expiringCount,
                customerReceivables,
                dealerPayables,
                collectionRatePct,
                topProducts,
                advice
        );
    }

    private int computeHealthScore(int activeCount, long outCount, long lowCount, long expiringCount,
                                   long expiredCount, BigDecimal revenue30, BigDecimal marginPct,
                                   BigDecimal collectionRatePct, BigDecimal growthPct) {
        int score = 78;
        if (activeCount == 0) return 50;

        // Margin impact
        if (revenue30.signum() > 0) {
            if (marginPct.compareTo(new BigDecimal("30")) >= 0) score += 10;
            else if (marginPct.compareTo(new BigDecimal("18")) >= 0) score += 5;
            else if (marginPct.compareTo(new BigDecimal("10")) < 0) score -= 12;
        } else {
            score -= 8;
        }

        // Growth momentum
        if (growthPct.compareTo(new BigDecimal("10")) >= 0) score += 6;
        else if (growthPct.compareTo(new BigDecimal("-10")) <= 0) score -= 8;

        // Stockouts & low stock
        score -= (int) Math.min(20, outCount * 6);
        score -= (int) Math.min(10, Math.max(0, lowCount - outCount) * 2);

        // Expiry exposure
        score -= (int) Math.min(18, expiredCount * 9);
        score -= (int) Math.min(12, Math.max(0, expiringCount - expiredCount) * 3);

        // Cash collection discipline
        if (collectionRatePct.compareTo(new BigDecimal("90")) >= 0) score += 4;
        else if (collectionRatePct.compareTo(new BigDecimal("70")) < 0) score -= 10;

        return Math.max(15, Math.min(100, score));
    }

    private List<AdviceItem> buildAdvice(int activeCount, long outCount, long lowCount, long expiringCount,
                                         long expiredCount, BigDecimal expiringVal, BigDecimal revenue30,
                                         BigDecimal prevRevenue, BigDecimal growthPct, BigDecimal marginPct,
                                         BigDecimal defaultPct, BigDecimal receivables, BigDecimal payables,
                                         BigDecimal collectionRate, List<TopProductMetric> topProducts) {
        List<AdviceItem> list = new ArrayList<>();

        if (activeCount == 0) {
            list.add(new AdviceItem("HIGH", "STOCK", "Register your opening catalog",
                    "You have no active products yet. Scan product labels or add your core items with cost, selling price, and expiry dates to unlock full margin and restock forecasting.",
                    "Scan or Add Products", "/products"));
            return list;
        }

        if (expiredCount > 0) {
            list.add(new AdviceItem("HIGH", "EXPIRY",
                    expiredCount + " expired item(s) still on active shelf",
                    "Remove expired stock immediately via a stock adjustment to protect customer trust and keep inventory valuation accurate.",
                    "Review Expired Stock", "/products?filter=expiring"));
        }

        if (expiringCount > expiredCount) {
            long soon = expiringCount - expiredCount;
            list.add(new AdviceItem("HIGH", "EXPIRY",
                    "Protect " + naira(expiringVal) + " in stock expiring within 1 year",
                    soon + " product(s) entered the 1-year expiry window. Run a 10–15% bundle discount or prioritize shelf placement to convert this inventory into cash before write-off.",
                    "Inspect Expiring Items", "/products?filter=expiring"));
        }

        if (outCount > 0) {
            list.add(new AdviceItem("HIGH", "STOCK",
                    "Restock " + outCount + " out-of-stock product(s) immediately",
                    "Zero-stock SKUs cause silent lost sales. Create supplier order tasks or place a purchase order right away so returning customers don't switch shops.",
                    "Restock Now", "/products?filter=out"));
        } else if (lowCount > 0) {
            String thresholdLabel = defaultPct.stripTrailingZeros().toPlainString() + "%";
            list.add(new AdviceItem("MEDIUM", "STOCK",
                    lowCount + " product(s) fell below your " + thresholdLabel + " alert threshold",
                    "Reordering before stock hits zero gives you leverage to negotiate better dealer terms and avoid emergency transport costs.",
                    "Open Low-Stock List", "/products?filter=low"));
        }

        if (revenue30.signum() > 0 && marginPct.compareTo(new BigDecimal("18")) < 0) {
            list.add(new AdviceItem("MEDIUM", "MARGIN",
                    "Gross margin is tight at " + marginPct + "%",
                    "Review your highest-volume items' supplier costs and avoid giving untracked discounts. Lifting average margin by 4–5% directly strengthens net profit without extra foot traffic.",
                    "Check Profitability", "/reports"));
        }

        if (receivables.signum() > 0 && collectionRate.compareTo(new BigDecimal("85")) < 0) {
            list.add(new AdviceItem("MEDIUM", "CASHFLOW",
                    "Follow up on " + naira(receivables) + " in customer credit",
                    "Your cash collection rate is " + collectionRate + "%. Send PDF receipt reminders to credit buyers and tighten credit caps so working capital stays liquid for restocking.",
                    "Collect Credit Balances", "/sales"));
        }

        if (payables.signum() > 0 && revenue30.signum() > 0 && payables.compareTo(revenue30) > 0) {
            list.add(new AdviceItem("MEDIUM", "CASHFLOW",
                    "Supplier payables (" + naira(payables) + ") exceed 30-day revenue",
                    "Pace new purchase orders to fast-moving items and schedule partial dealer settlements from daily sales collections to keep supplier credit in good standing.",
                    "Review Dealer Balances", "/dealers"));
        }

        if (revenue30.signum() == 0) {
            list.add(new AdviceItem("TIP", "REVENUE",
                    "Record sales at the Sales Counter to unlock trend insights",
                    "Once you log daily sales, this advisor automatically tracks your 30-day growth rate, profit margin per product, and fastest-moving stock.",
                    "Open Sales Counter", "/sales"));
        } else if (!topProducts.isEmpty()) {
            TopProductMetric star = topProducts.get(0);
            String trendNote = prevRevenue.signum() > 0
                    ? " Overall revenue is " + (growthPct.signum() >= 0 ? "up +" : "down ") + growthPct + "% vs the prior 30 days."
                    : "";
            list.add(new AdviceItem("TIP", "REVENUE",
                    "Double down on your #1 seller: " + star.productName(),
                    star.productName() + " generated " + naira(star.revenue()) + " (" + star.unitsSold()
                            + " units, " + naira(star.profit()) + " gross profit) in the last 30 days. Never let this item drop below safety stock." + trendNote,
                    "View Sales Reports", "/reports"));
        }

        return list;
    }

    private String buildHeadline(String rating, BigDecimal rev, BigDecimal margin, long outCount, long expiringCount) {
        if (rev.signum() == 0) {
            return "Ready for lift-off — log sales to activate live revenue & growth forecasting.";
        }
        return switch (rating) {
            case "THRIVING" -> "Strong momentum — healthy " + margin + "% gross margin with well-controlled stock.";
            case "STABLE" -> "Steady operations — " + naira(rev) + " in 30-day sales; a few stock & expiry actions can boost profit.";
            case "NEEDS_ATTENTION" -> "Watch closely — " + outCount + " stockout(s) and " + expiringCount + " expiring item(s) need action.";
            default -> "Immediate action needed — protect cashflow, clear expiring stock, and restock key lines.";
        };
    }

    private String buildSummary(String bizName, int saleCount, BigDecimal rev, BigDecimal profit,
                                BigDecimal margin, BigDecimal stockVal, long expiringCount,
                                BigDecimal expiringVal, BigDecimal receivables) {
        return bizName + " completed " + saleCount + " sale(s) totaling " + naira(rev)
                + " over the last 30 days, earning " + naira(profit) + " in gross profit (" + margin + "% margin). "
                + "Current stock on hand is valued at " + naira(stockVal) + " at cost"
                + (expiringCount > 0 ? ", with " + naira(expiringVal) + " across " + expiringCount + " item(s) inside the 1-year expiry window" : "")
                + (receivables.signum() > 0 ? ", and " + naira(receivables) + " awaiting collection from credit customers." : ".");
    }

    private static BigDecimal orZero(BigDecimal v) {
        return v == null ? BigDecimal.ZERO : v;
    }

    private static BigDecimal pct(BigDecimal part, BigDecimal whole) {
        if (whole == null || whole.signum() == 0) return BigDecimal.ZERO;
        return part.multiply(BigDecimal.valueOf(100)).divide(whole, 2, RoundingMode.HALF_UP);
    }

    private static String naira(BigDecimal amount) {
        DecimalFormat df = new DecimalFormat("#,##0.00", DecimalFormatSymbols.getInstance(Locale.US));
        return "₦" + df.format(orZero(amount));
    }

    private static class ProductAccumulator {
        final Long productId;
        final String name;
        long units;
        BigDecimal revenue = BigDecimal.ZERO;
        BigDecimal profit = BigDecimal.ZERO;

        ProductAccumulator(Long productId, String name) {
            this.productId = productId;
            this.name = name;
        }

        void add(int qty, BigDecimal rev, BigDecimal prof) {
            this.units += qty;
            this.revenue = this.revenue.add(rev);
            this.profit = this.profit.add(prof);
        }
    }
}
