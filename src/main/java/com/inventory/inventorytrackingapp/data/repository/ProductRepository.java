package com.inventory.inventorytrackingapp.data.repository;

import com.inventory.inventorytrackingapp.data.entity.Product;
import jakarta.persistence.LockModeType;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
public interface ProductRepository extends JpaRepository<Product, Long> {

    Optional<Product> findByIdAndBusinessId(Long id, Long businessId);

    boolean existsByBusinessIdAndSkuIgnoreCase(Long businessId, String sku);

    List<Product> findByBusinessIdAndIdIn(Long businessId, Collection<Long> ids);

    Page<Product> findByBusinessIdAndActiveTrue(Long businessId, Pageable pageable);

    @Query("""
            select p from Product p
            where p.businessId = :bid and p.active = true
              and (lower(p.name) like lower(concat('%', :q, '%'))
                   or lower(p.sku) like lower(concat('%', :q, '%')))
            """)
    Page<Product> search(@Param("bid") Long businessId, @Param("q") String query, Pageable pageable);

    /**
     * Locks the rows until the transaction ends. Two cashiers selling the last item at the same
     * moment are served one after the other. Ordered by id so locks are always taken in the same
     * order, which prevents deadlocks.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Product p where p.businessId = :bid and p.id in :ids order by p.id")
    List<Product> lockAll(@Param("bid") Long businessId, @Param("ids") Collection<Long> ids);

    /** The low-stock rule in SQL: quantity <= referenceLevel x pct / 100. */
    @Query("""
            select p from Product p
            where p.businessId = :bid and p.active = true and p.referenceLevel > 0
              and p.quantityOnHand <= p.referenceLevel * coalesce(p.reorderPct, :defaultPct) / 100
            order by p.name
            """)
    List<Product> findLowStock(@Param("bid") Long businessId, @Param("defaultPct") BigDecimal defaultPct);

    @Query("""
            select p from Product p
            where p.businessId = :bid and p.active = true and p.referenceLevel > 0
              and p.quantityOnHand <= p.referenceLevel * coalesce(p.reorderPct, :defaultPct) / 100
            order by p.name
            """)
    List<Product> findLowStock(@Param("bid") Long businessId, @Param("defaultPct") BigDecimal defaultPct,
                               Pageable pageable);

    @Query("""
            select count(p) from Product p
            where p.businessId = :bid and p.active = true and p.referenceLevel > 0
              and p.quantityOnHand <= p.referenceLevel * coalesce(p.reorderPct, :defaultPct) / 100
            """)
    long countLowStock(@Param("bid") Long businessId, @Param("defaultPct") BigDecimal defaultPct);

    List<Product> findByBusinessIdAndActiveTrueOrderByName(Long businessId);

    List<Product> findByBusinessIdAndLowStockAlertedTrue(Long businessId);

    @Query("""
            select p from Product p
            where p.businessId = :bid and p.active = true
              and p.expiryDate is not null and p.expiryDate <= :cutoff
            order by p.expiryDate asc, p.name asc
            """)
    List<Product> findExpiring(@Param("bid") Long businessId, @Param("cutoff") LocalDate cutoff, Pageable pageable);

    @Query("""
            select count(p) from Product p
            where p.businessId = :bid and p.active = true
              and p.expiryDate is not null and p.expiryDate <= :cutoff
            """)
    long countExpiring(@Param("bid") Long businessId, @Param("cutoff") LocalDate cutoff);

    List<Product> findByBusinessIdAndExpiryAlertedTrue(Long businessId);

    long countByBusinessIdAndActiveTrueAndQuantityOnHand(Long businessId, int quantityOnHand);

    @Query("select sum(p.costPrice * p.quantityOnHand) from Product p where p.businessId = :bid and p.active = true")
    BigDecimal stockValue(@Param("bid") Long businessId);

    /** Products currently in the 30-day Trash bin for this business (newest deleted first). */
    @Query("""
            select p from Product p
            where p.businessId = :bid and p.active = false and p.purged = false
              and p.deletedAt is not null and p.deletedAt >= :cutoff
            order by p.deletedAt desc
            """)
    List<Product> findTrash(@Param("bid") Long businessId, @Param("cutoff") Instant cutoff);

    /** Trashed products past their 30-day retention window across all businesses for scheduled purge. */
    @Query("""
            select p from Product p
            where p.active = false and p.purged = false
              and p.deletedAt is not null and p.deletedAt < :cutoff
            """)
    List<Product> findExpiredTrash(@Param("cutoff") Instant cutoff);
}
