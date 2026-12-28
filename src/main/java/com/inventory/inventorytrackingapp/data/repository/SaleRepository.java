package com.inventory.inventorytrackingapp.data.repository;

import com.inventory.inventorytrackingapp.data.entity.Sale;
import com.inventory.inventorytrackingapp.data.enums.SaleStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
public interface SaleRepository extends JpaRepository<Sale, Long> {

    Optional<Sale> findByIdAndBusinessId(Long id, Long businessId);

    Optional<Sale> findByBusinessIdAndIdempotencyKey(Long businessId, String idempotencyKey);

    Page<Sale> findByBusinessId(Long businessId, Pageable pageable);

    @Query("""
            select s from Sale s
            where s.businessId = :bid
              and (:status is null or s.status = :status)
              and (:from is null or s.soldAt >= :from)
              and (:to is null or s.soldAt < :to)
              and (:customer is null or lower(s.customerName) like lower(concat('%', :customer, '%')))
            """)
    Page<Sale> search(@Param("bid") Long businessId, @Param("status") SaleStatus status,
                      @Param("from") Instant from, @Param("to") Instant to,
                      @Param("customer") String customer, Pageable pageable);

    /** Completed sales with line items for profit/margin reporting over a date range. */
    @Query("""
            select distinct s from Sale s left join fetch s.items
            where s.businessId = :bid and s.status = com.inventory.inventorytrackingapp.data.enums.SaleStatus.COMPLETED
              and s.soldAt >= :from and s.soldAt < :to
            """)
    List<Sale> findCompletedWithItemsInRange(@Param("bid") Long businessId, @Param("from") Instant from,
                                             @Param("to") Instant to);

    @Query("""
            select sum(s.total) from Sale s
            where s.businessId = :bid and s.status = com.inventory.inventorytrackingapp.data.enums.SaleStatus.COMPLETED
              and s.soldAt >= :from and s.soldAt < :to
            """)
    BigDecimal sumTotal(@Param("bid") Long businessId, @Param("from") Instant from, @Param("to") Instant to);

    /** Money customers still owe us (credit sales). */
    @Query("""
            select sum(s.total - s.amountPaid) from Sale s
            where s.businessId = :bid and s.status = com.inventory.inventorytrackingapp.data.enums.SaleStatus.COMPLETED
            """)
    BigDecimal outstandingTotal(@Param("bid") Long businessId);
}
