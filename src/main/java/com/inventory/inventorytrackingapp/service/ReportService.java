package com.inventory.inventorytrackingapp.service;

import com.inventory.inventorytrackingapp.data.entity.Business;
import com.inventory.inventorytrackingapp.data.entity.Product;
import com.inventory.inventorytrackingapp.data.entity.Sale;
import com.inventory.inventorytrackingapp.data.entity.SaleItem;
import com.inventory.inventorytrackingapp.data.entity.StockMovement;
import com.inventory.inventorytrackingapp.data.enums.MovementType;
import com.inventory.inventorytrackingapp.data.repository.BusinessRepository;
import com.inventory.inventorytrackingapp.data.repository.ProductRepository;
import com.inventory.inventorytrackingapp.data.repository.SaleRepository;
import com.inventory.inventorytrackingapp.data.repository.StockMovementRepository;
import com.inventory.inventorytrackingapp.dto.response.SalesReportResponse;
import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Sales profitability reporting and CSV exports for inventory and stock movements. */
@Service
@Transactional(readOnly = true)
public class ReportService {

    static final int MAX_EXPORT_ROWS = 10_000;

    private final BusinessRepository businesses;
    private final SaleRepository sales;
    private final ProductRepository products;
    private final StockMovementRepository movements;
    private final CurrentUser currentUser;

    public ReportService(BusinessRepository businesses, SaleRepository sales, ProductRepository products,
                         StockMovementRepository movements, CurrentUser currentUser) {
        this.businesses = businesses;
        this.sales = sales;
        this.products = products;
        this.movements = movements;
        this.currentUser = currentUser;
    }

    /**
     * Summarizes revenue, COGS (using item cost snapshots), gross profit and collections
     * over [from, to). Defaults to the current calendar month in the business's time zone.
     */
    public SalesReportResponse salesSummary(Instant from, Instant to) {
        Long bid = currentUser.businessId();
        Business business = businesses.findById(bid).orElseThrow(() -> new NotFoundException("Business", bid));
        ZoneId zone = ZoneId.of(business.getTimezone());
        LocalDate today = LocalDate.now(zone);

        Instant start = from != null ? from : today.withDayOfMonth(1).atStartOfDay(zone).toInstant();
        Instant end = to != null ? to : today.plusDays(1).atStartOfDay(zone).toInstant();
        if (!start.isBefore(end)) {
            throw new BusinessRuleException("'from' must be earlier than 'to'");
        }

        List<Sale> completed = sales.findCompletedWithItemsInRange(bid, start, end);
        BigDecimal netRevenue = BigDecimal.ZERO;
        BigDecimal discounts = BigDecimal.ZERO;
        BigDecimal cogs = BigDecimal.ZERO;
        BigDecimal collected = BigDecimal.ZERO;
        BigDecimal refunded = BigDecimal.ZERO;
        long itemsSold = 0;

        for (Sale s : completed) {
            netRevenue = netRevenue.add(s.getTotal());
            discounts = discounts.add(s.getDiscount());
            collected = collected.add(s.getAmountPaid());
            refunded = refunded.add(s.getRefundedAmount());
            for (SaleItem item : s.getItems()) {
                int netQty = Math.max(0, item.getQuantity() - item.getQtyReturned());
                itemsSold += netQty;
                cogs = cogs.add(item.getUnitCost().multiply(BigDecimal.valueOf(netQty)));
            }
        }

        BigDecimal grossRevenue = netRevenue.add(discounts);
        BigDecimal grossProfit = netRevenue.subtract(cogs);
        BigDecimal marginPct = netRevenue.signum() > 0
                ? grossProfit.multiply(BigDecimal.valueOf(100)).divide(netRevenue, 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;
        BigDecimal outstanding = netRevenue.subtract(collected).max(BigDecimal.ZERO);

        return new SalesReportResponse(start, end, completed.size(), itemsSold, grossRevenue, discounts,
                netRevenue, cogs, grossProfit, marginPct, collected, outstanding, refunded);
    }

    /** Exports active products with stock valuation and low-stock status as CSV. */
    public String exportInventoryCsv() {
        Long bid = currentUser.businessId();
        Business business = businesses.findById(bid).orElseThrow(() -> new NotFoundException("Business", bid));
        BigDecimal defaultPct = business.getDefaultLowStockPct();
        List<Product> list = products.findByBusinessIdAndActiveTrueOrderByName(bid);

        StringBuilder sb = new StringBuilder();
        sb.append("SKU,Name,Category,Unit,CostPrice,SellingPrice,QuantityOnHand,StockValue,ReferenceLevel,LowStockThreshold,LowStock\n");
        for (Product p : list) {
            BigDecimal stockValue = p.getCostPrice().multiply(BigDecimal.valueOf(p.getQuantityOnHand()));
            sb.append(csv(p.getSku())).append(',')
                    .append(csv(p.getName())).append(',')
                    .append(csv(p.getCategory())).append(',')
                    .append(csv(p.getUnit())).append(',')
                    .append(p.getCostPrice()).append(',')
                    .append(p.getSellingPrice()).append(',')
                    .append(p.getQuantityOnHand()).append(',')
                    .append(stockValue).append(',')
                    .append(p.getReferenceLevel()).append(',')
                    .append(p.lowStockThreshold(defaultPct)).append(',')
                    .append(p.isLowStock(defaultPct)).append('\n');
        }
        return sb.toString();
    }

    /** Exports filtered stock ledger movements (capped at 10,000 rows) as CSV. */
    public String exportMovementsCsv(Long productId, MovementType type, Instant from, Instant to) {
        Long bid = currentUser.businessId();
        List<StockMovement> list = movements.findForExport(
                bid, productId, type, from, to, PageRequest.of(0, MAX_EXPORT_ROWS));

        StringBuilder sb = new StringBuilder();
        sb.append("Id,CreatedAt,ProductId,Type,QuantityChange,QuantityAfter,ReferenceType,ReferenceId,Reason,CreatedBy\n");
        for (StockMovement m : list) {
            sb.append(m.getId()).append(',')
                    .append(m.getCreatedAt() != null ? m.getCreatedAt() : "").append(',')
                    .append(m.getProductId()).append(',')
                    .append(m.getType()).append(',')
                    .append(m.getQuantityChange()).append(',')
                    .append(m.getQuantityAfter()).append(',')
                    .append(csv(m.getReferenceType())).append(',')
                    .append(m.getReferenceId() != null ? m.getReferenceId() : "").append(',')
                    .append(csv(m.getReason())).append(',')
                    .append(m.getCreatedBy() != null ? m.getCreatedBy() : "").append('\n');
        }
        return sb.toString();
    }

    /** RFC 4180 CSV escaping with spreadsheet formula-injection neutralization. */
    static String csv(String value) {
        if (value == null) {
            return "";
        }
        String safe = value;
        if (!safe.isEmpty()) {
            char first = safe.charAt(0);
            if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t' || first == '\r') {
                safe = "'" + safe;
            }
        }
        if (safe.indexOf(',') >= 0 || safe.indexOf('"') >= 0 || safe.indexOf('\n') >= 0 || safe.indexOf('\r') >= 0) {
            return "\"" + safe.replace("\"", "\"\"") + "\"";
        }
        return safe;
    }
}
