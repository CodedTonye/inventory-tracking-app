package com.inventory.inventorytrackingapp.security;
/** Role expressions for @PreAuthorize, so rules are written once and read the same everywhere. */
public final class Perm {

    public static final String OWNER = "hasRole('OWNER')";
    public static final String MANAGER_UP = "hasAnyRole('OWNER','MANAGER')";

    private Perm() {
    }
}
