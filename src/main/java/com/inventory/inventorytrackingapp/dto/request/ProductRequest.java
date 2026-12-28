package com.inventory.inventorytrackingapp.dto.request;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;

public record ProductRequest(
        /** Optional custom SKU; auto-generated from the product name when omitted or blank. */
        @Size(max = 64) String sku,
        @NotBlank @Size(max = 255) String name,
        @Size(max = 30) String unit,
        @Size(max = 100) String category,
        @NotNull @DecimalMin("0.00") @Digits(integer = 13, fraction = 2) BigDecimal costPrice,
        @NotNull @DecimalMin("0.00") @Digits(integer = 13, fraction = 2) BigDecimal sellingPrice,
        /** "Full stock" quantity. Defaults to the opening quantity when omitted. */
        @Min(0) @Max(1_000_000_000) Integer referenceLevel,
        /** Optional per-product low-stock percentage; empty means "use the business default". */
        @DecimalMin("0.00") @DecimalMax("100.00") @Digits(integer = 3, fraction = 2) BigDecimal reorderPct,
        Long preferredDealerId,
        /** Used only when creating a product; later quantity changes go through stock movements. */
        @Min(0) @Max(1_000_000_000) Integer openingQuantity,
        /** Optional product expiration date; triggers alerts starting 1 year before expiry. */
        LocalDate expiryDate) {

    /** Backwards-compatible constructor for tests/callers omitting expiryDate. */
    public ProductRequest(String sku, String name, String unit, String category, BigDecimal costPrice,
                          BigDecimal sellingPrice, Integer referenceLevel, BigDecimal reorderPct,
                          Long preferredDealerId, Integer openingQuantity) {
        this(sku, name, unit, category, costPrice, sellingPrice, referenceLevel, reorderPct,
                preferredDealerId, openingQuantity, null);
    }
}
