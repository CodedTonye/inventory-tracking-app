package com.inventory.inventorytrackingapp.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record PurchaseRequest(
        @NotNull Long dealerId,
        @Size(max = 64) String refNo,
        LocalDate orderDate,
        @NotEmpty @Size(max = 200) @Valid List<Item> items) {

    /** unitCost is optional: the product's current cost price is used when it is missing. */
    public record Item(
            @NotNull Long productId,
            @Min(1) @Max(1_000_000) int quantity,
            @DecimalMin("0.00") @Digits(integer = 13, fraction = 2) BigDecimal unitCost) {
    }
}
