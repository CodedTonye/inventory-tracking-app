package com.inventory.inventorytrackingapp.util;

import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import java.math.BigDecimal;

/** Guards money amounts so they always fit the DECIMAL(15,2) database columns. */
public final class Money {

    public static final BigDecimal MAX = new BigDecimal("9999999999999.99");

    private Money() {
    }

    public static BigDecimal requireWithinLimit(BigDecimal amount, String what) {
        if (amount.compareTo(MAX) > 0) {
            throw new BusinessRuleException(what + " is too large (the maximum is " + MAX.toPlainString() + ")");
        }
        return amount;
    }
}
