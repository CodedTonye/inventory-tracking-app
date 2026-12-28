package com.inventory.inventorytrackingapp.dto.response;

import com.inventory.inventorytrackingapp.data.entity.Product;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;

public record ProductResponse(Long id, String sku, String name, String unit, String category,
                              BigDecimal costPrice, BigDecimal sellingPrice, int quantityOnHand,
                              int referenceLevel, BigDecimal reorderPct, int lowStockThreshold,
                              boolean lowStock, Long preferredDealerId, boolean active,
                              LocalDate expiryDate, boolean expiringSoon, boolean expired, Long daysUntilExpiry,
                              Instant deletedAt, Long daysLeftInTrash) {

    public static ProductResponse from(Product p, BigDecimal defaultPct) {
        return from(p, defaultPct, LocalDate.now(ZoneOffset.UTC));
    }

    public static ProductResponse from(Product p, BigDecimal defaultPct, LocalDate today) {
        Instant now = Instant.now();
        return new ProductResponse(p.getId(), p.getSku(), p.getName(), p.getUnit(), p.getCategory(),
                p.getCostPrice(), p.getSellingPrice(), p.getQuantityOnHand(), p.getReferenceLevel(),
                p.getReorderPct(), p.lowStockThreshold(defaultPct), p.isLowStock(defaultPct),
                p.getPreferredDealerId(), p.isActive(), p.getExpiryDate(),
                p.isExpiringSoon(today), p.isExpired(today), p.daysUntilExpiry(today),
                p.getDeletedAt(), p.daysLeftInTrash(now));
    }
}
