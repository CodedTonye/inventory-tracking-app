package com.inventory.inventorytrackingapp.dto.request;

import com.inventory.inventorytrackingapp.data.enums.PaymentMethod;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;

/**
 * discount defaults to 0. amountPaid defaults to the full total. Paying less is a credit sale
 * and needs a customerName. unitPrice defaults to the product's selling price.
 */
public record SaleRequest(
        @Size(max = 255) String customerName,
        @DecimalMin("0.00") @Digits(integer = 13, fraction = 2) BigDecimal discount,
        PaymentMethod paymentMethod,
        @DecimalMin("0.00") @Digits(integer = 13, fraction = 2) BigDecimal amountPaid,
        @NotEmpty @Size(max = 200) @Valid List<Item> items) {

    public record Item(
            @NotNull Long productId,
            @Min(1) @Max(1_000_000) int quantity,
            @DecimalMin("0.00") @Digits(integer = 13, fraction = 2) BigDecimal unitPrice) {
    }
}
