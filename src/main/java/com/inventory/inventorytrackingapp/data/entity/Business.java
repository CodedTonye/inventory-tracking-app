package com.inventory.inventorytrackingapp.data.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
/** The tenant. Every other table points back to one business. */
@Entity
@Table(name = "business")
@Getter
@Setter
@NoArgsConstructor
public class Business extends BaseEntity {

    @Column(nullable = false)
    private String name;

    @Column(nullable = false, length = 3, columnDefinition = "CHAR(3)")
    private String currency;

    @Column(nullable = false, length = 64)
    private String timezone = "UTC";

    /** Default low-stock percentage (40%), customizable per business in Settings. */
    @Column(name = "default_low_stock_pct", nullable = false, precision = 5, scale = 2)
    private BigDecimal defaultLowStockPct = new BigDecimal("40.00");
}
