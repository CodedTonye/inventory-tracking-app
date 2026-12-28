package com.inventory.inventorytrackingapp.exception;
/** The request clashes with existing data (e.g. duplicate SKU). Mapped to HTTP 409. */
public class ConflictException extends RuntimeException {

    public ConflictException(String message) {
        super(message);
    }
}
