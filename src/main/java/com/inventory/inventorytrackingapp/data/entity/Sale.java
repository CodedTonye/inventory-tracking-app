package com.inventory.inventorytrackingapp.data.entity;

import com.inventory.inventorytrackingapp.data.enums.SaleStatus;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
@Entity
@Table(name = "sale")
@Getter
@Setter
@NoArgsConstructor
public class Sale extends BaseEntity {

    /** Optimistic lock: two people changing the same record at once cannot both succeed. */
    @Version
    private long version;

    /** Optional client-supplied key that makes a retried checkout safe (see SaleService.checkout). */
    @Column(name = "idempotency_key", length = 64)
    private String idempotencyKey;

    @Column(name = "business_id", nullable = false)
    private Long businessId;

    @Column(name = "receipt_no", length = 30)
    private String receiptNo;

    @Column(name = "customer_name")
    private String customerName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private SaleStatus status = SaleStatus.COMPLETED;

    @Column(nullable = false, precision = 15, scale = 2)
    private BigDecimal discount = BigDecimal.ZERO;

    @Column(nullable = false, precision = 15, scale = 2)
    private BigDecimal total = BigDecimal.ZERO;

    @Column(name = "amount_paid", nullable = false, precision = 15, scale = 2)
    private BigDecimal amountPaid = BigDecimal.ZERO;

    @Column(name = "refunded_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal refundedAmount = BigDecimal.ZERO;

    @Column(name = "void_reason", length = 500)
    private String voidReason;

    @Column(name = "sold_at", nullable = false)
    private Instant soldAt;

    @Column(name = "created_by", nullable = false)
    private Long createdBy;

    @OneToMany(mappedBy = "sale", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<SaleItem> items = new ArrayList<>();

    @OneToMany(mappedBy = "sale", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<SalePayment> payments = new ArrayList<>();

    public void addItem(SaleItem item) {
        item.setSale(this);
        items.add(item);
    }

    public void addPayment(SalePayment payment) {
        payment.setSale(this);
        payments.add(payment);
        amountPaid = amountPaid.add(payment.getAmount());
    }

    public BigDecimal balance() {
        return total.subtract(amountPaid);
    }
}
