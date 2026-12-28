package com.inventory.inventorytrackingapp.data.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
/** A supplier. The brief calls them "dealers". */
@Entity
@Table(name = "dealer")
@Getter
@Setter
@NoArgsConstructor
public class Dealer extends BaseEntity {

    @Column(name = "business_id", nullable = false)
    private Long businessId;

    @Column(nullable = false)
    private String name;

    @Column(length = 50)
    private String phone;

    private String email;

    @Column(length = 500)
    private String address;

    @Column(name = "payment_terms")
    private String paymentTerms;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(nullable = false)
    private boolean active = true;
}
