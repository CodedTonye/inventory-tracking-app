package com.inventory.inventorytrackingapp.data.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
@Entity
@Table(name = "product")
@Getter
@Setter
@NoArgsConstructor
public class Product extends BaseEntity {

    /** Optimistic lock: if two people edit the same product, the second save fails instead of overwriting. */
    @Version
    private long version;

    @Column(name = "business_id", nullable = false)
    private Long businessId;

    @Column(nullable = false, length = 64)
    private String sku;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false, length = 30)
    private String unit = "piece";

    @Column(length = 100)
    private String category;

    @Column(name = "cost_price", nullable = false, precision = 15, scale = 2)
    private BigDecimal costPrice = BigDecimal.ZERO;

    @Column(name = "selling_price", nullable = false, precision = 15, scale = 2)
    private BigDecimal sellingPrice = BigDecimal.ZERO;

    /** Changed only through InventoryService, so it always matches the stock ledger. */
    @Column(name = "quantity_on_hand", nullable = false)
    private int quantityOnHand;

    /** What "full stock" means for this product. The low-stock percentage is measured against it. */
    @Column(name = "reference_level", nullable = false)
    private int referenceLevel;

    /** Optional per-product override of the business default percentage. */
    @Column(name = "reorder_pct", precision = 5, scale = 2)
    private BigDecimal reorderPct;

    /** True while an alert is open, so the owner gets one alert per low period, not one per sale. */
    @Column(name = "low_stock_alerted", nullable = false)
    private boolean lowStockAlerted;

    /** Months before expiry when the product starts raising expiration alerts. */
    /** Number of months before expiration when alerts begin (1 year). */
    public static final int EXPIRY_ALERT_MONTHS = 12;

    @Column(name = "preferred_dealer_id")
    private Long preferredDealerId;

    /** Optional expiration date (for food, medicine, cosmetics, etc.). */
    @Column(name = "expiry_date")
    private LocalDate expiryDate;

    /** True while an expiry alert is open for this product's current expiration date. */
    @Column(name = "expiry_alerted", nullable = false)
    private boolean expiryAlerted;

    /** Number of days deleted products remain recoverable in Trash before permanent purge. */
    public static final int TRASH_RETENTION_DAYS = 30;

    @Column(nullable = false)
    private boolean active = true;

    /** Timestamp when the product was moved to Trash (null when active or permanently purged). */
    @Column(name = "deleted_at")
    private Instant deletedAt;

    /** True once permanently deleted from Trash (preserves historical sales/ledger FK integrity). */
    @Column(nullable = false)
    private boolean purged = false;

    /** Alert level in units: referenceLevel x percentage / 100, rounded down. */
    public int lowStockThreshold(BigDecimal businessDefaultPct) {
        BigDecimal pct = reorderPct != null ? reorderPct : businessDefaultPct;
        return BigDecimal.valueOf(referenceLevel)
                .multiply(pct)
                .divide(BigDecimal.valueOf(100), 0, RoundingMode.FLOOR)
                .intValue();
    }

    /** Low when at or below the alert level. A product with no reference level never alerts. */
    public boolean isLowStock(BigDecimal businessDefaultPct) {
        return referenceLevel > 0 && quantityOnHand <= lowStockThreshold(businessDefaultPct);
    }

    /** True when the expiration date is strictly before today. */
    public boolean isExpired(LocalDate today) {
        return expiryDate != null && expiryDate.isBefore(today);
    }

    /** True when the product expires today or within the next 1 year (12 months). */
    public boolean isExpiringSoon(LocalDate today) {
        return expiryDate != null && !expiryDate.isBefore(today) && !expiryDate.isAfter(today.plusMonths(EXPIRY_ALERT_MONTHS));
    }

    /** True when the product is either expired or within the 1-year expiration alert window. */
    public boolean needsExpiryAlert(LocalDate today) {
        return expiryDate != null && !expiryDate.isAfter(today.plusMonths(EXPIRY_ALERT_MONTHS));
    }

    public Long daysUntilExpiry(LocalDate today) {
        return expiryDate == null ? null : ChronoUnit.DAYS.between(today, expiryDate);
    }

    /** Days remaining in Trash before automatic 30-day purge (null if not in Trash). */
    public Long daysLeftInTrash(Instant now) {
        if (active || purged || deletedAt == null) return null;
        long elapsed = ChronoUnit.DAYS.between(deletedAt, now);
        return Math.max(0L, TRASH_RETENTION_DAYS - elapsed);
    }
}
