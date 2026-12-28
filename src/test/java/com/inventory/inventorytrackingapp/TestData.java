package com.inventory.inventorytrackingapp;

import com.inventory.inventorytrackingapp.data.entity.AppUser;
import com.inventory.inventorytrackingapp.data.entity.Business;
import com.inventory.inventorytrackingapp.data.entity.Dealer;
import com.inventory.inventorytrackingapp.data.entity.Product;
import com.inventory.inventorytrackingapp.data.enums.Role;
import java.math.BigDecimal;
import org.springframework.test.util.ReflectionTestUtils;

/** Small builders shared by the tests. Ids are set by reflection because the database normally assigns them. */
public final class TestData {

    private TestData() {
    }

    public static <T> T withId(T entity, Long id) {
        ReflectionTestUtils.setField(entity, "id", id);
        return entity;
    }

    /** A product in business 1 that sells for 10.00 and costs 8.00. */
    public static Product product(Long id, String name, String sku, int quantity, int referenceLevel) {
        Product p = new Product();
        p.setBusinessId(1L);
        p.setName(name);
        p.setSku(sku);
        p.setUnit("bag");
        p.setCostPrice(new BigDecimal("8.00"));
        p.setSellingPrice(new BigDecimal("10.00"));
        p.setQuantityOnHand(quantity);
        p.setReferenceLevel(referenceLevel);
        return withId(p, id);
    }

    public static Dealer dealer(Long id, String name) {
        Dealer d = new Dealer();
        d.setBusinessId(1L);
        d.setName(name);
        return withId(d, id);
    }

    public static Business business(Long id) {
        Business b = new Business();
        b.setName("Demo Store");
        b.setCurrency("NGN");
        b.setDefaultLowStockPct(new BigDecimal("20.00"));
        return withId(b, id);
    }

    public static AppUser user(Long id, Role role, boolean active) {
        AppUser u = new AppUser();
        u.setBusinessId(1L);
        u.setName("Test " + role);
        u.setEmail(role.name().toLowerCase() + "@test.local");
        u.setPasswordHash("hash");
        u.setRole(role);
        u.setActive(active);
        return withId(u, id);
    }
}
