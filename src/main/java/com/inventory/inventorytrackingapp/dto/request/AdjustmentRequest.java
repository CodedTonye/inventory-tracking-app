package com.inventory.inventorytrackingapp.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** delta is signed: -3 removes three units (damage, theft), +3 adds three (found stock, correction). */
public record AdjustmentRequest(
        @NotNull Long productId,
        @NotNull @Min(-1_000_000_000) @Max(1_000_000_000) Integer delta,
        @NotBlank @Size(max = 500) String reason) {
}
