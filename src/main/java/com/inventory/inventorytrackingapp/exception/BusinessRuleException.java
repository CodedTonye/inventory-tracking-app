package com.inventory.inventorytrackingapp.exception;
/** A valid request that breaks a business rule (e.g. not enough stock). Mapped to HTTP 422. */
public class BusinessRuleException extends RuntimeException {

    public BusinessRuleException(String message) {
        super(message);
    }
}
