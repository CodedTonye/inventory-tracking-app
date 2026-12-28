package com.inventory.inventorytrackingapp.dto.request;

import com.inventory.inventorytrackingapp.data.enums.PaymentMethod;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;

/** Used for paying a dealer (purchase) or collecting a customer balance (sale). */
public record PaymentRequest(
        @NotNull @DecimalMin("0.01") @Digits(integer = 13, fraction = 2) BigDecimal amount,
        @NotNull PaymentMethod method) {
}
