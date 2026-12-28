package com.inventory.inventorytrackingapp.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Returns one or more items from a completed sale back into stock. */
public record ReturnRequest(
        @NotBlank @Size(max = 500) String reason,
        @NotEmpty @Size(max = 200) @Valid List<Line> lines) {

    public record Line(@NotNull Long itemId, @Min(1) @Max(1_000_000) int quantity) {
    }
}
