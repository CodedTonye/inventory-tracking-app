package com.inventory.inventorytrackingapp.dto.request;

import com.inventory.inventorytrackingapp.util.ValidName;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record SettingsRequest(
        @NotBlank @ValidName String name,
        @NotBlank @Size(min = 3, max = 3) String currency,
        @NotBlank @Size(max = 64) String timezone,
        @NotNull @DecimalMin("0.00") @DecimalMax("100.00") @Digits(integer = 3, fraction = 2) BigDecimal defaultLowStockPct) {

    public SettingsRequest {
        currency = currency != null ? currency.trim() : null;
        timezone = timezone != null ? timezone.trim() : null;
    }
}
