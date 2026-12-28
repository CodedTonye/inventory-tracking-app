package com.inventory.inventorytrackingapp.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Receiving can be partial: list only what arrived, per purchase line. */
public record ReceiveRequest(@NotEmpty @Size(max = 200) @Valid List<Line> lines) {

    public record Line(@NotNull Long itemId, @Min(1) @Max(1_000_000) int quantity) {
    }
}
