package com.inventory.inventorytrackingapp.data.repository;

import com.inventory.inventorytrackingapp.data.entity.Purchase;
import com.inventory.inventorytrackingapp.data.enums.PurchaseStatus;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
public interface PurchaseRepository extends JpaRepository<Purchase, Long> {

    interface DealerBalance {
        Long getDealerId();
        BigDecimal getBalance();
    }

    Optional<Purchase> findByIdAndBusinessId(Long id, Long businessId);

    /** "join fetch" loads the dealer in the same query, so the list does not run one query per row. */
    @Query(value = "select p from Purchase p join fetch p.dealer where p.businessId = :bid",
            countQuery = "select count(p) from Purchase p where p.businessId = :bid")
    Page<Purchase> findAllWithDealer(@Param("bid") Long businessId, Pageable pageable);

    @Query(value = """
            select p from Purchase p join fetch p.dealer
            where p.businessId = :bid
              and (:status is null or p.status = :status)
              and (:dealerId is null or p.dealer.id = :dealerId)
              and (:from is null or p.orderDate >= :from)
              and (:to is null or p.orderDate <= :to)
            """,
            countQuery = """
            select count(p) from Purchase p
            where p.businessId = :bid
              and (:status is null or p.status = :status)
              and (:dealerId is null or p.dealer.id = :dealerId)
              and (:from is null or p.orderDate >= :from)
              and (:to is null or p.orderDate <= :to)
            """)
    Page<Purchase> search(@Param("bid") Long businessId, @Param("status") PurchaseStatus status,
                          @Param("dealerId") Long dealerId, @Param("from") LocalDate from,
                          @Param("to") LocalDate to, Pageable pageable);

    /** Open orders waiting to be received at the door (ordered newest first). */
    @Query("""
            select p from Purchase p join fetch p.dealer
            where p.businessId = :bid and p.status in :statuses
            order by p.id desc
            """)
    List<Purchase> findByBusinessIdAndStatusInOrderByIdDesc(@Param("bid") Long businessId,
                                                            @Param("statuses") Collection<PurchaseStatus> statuses,
                                                            Pageable pageable);

    @Query("""
            select sum(p.total - p.amountPaid) from Purchase p
            where p.businessId = :bid and p.dealer.id = :dealerId and p.status in :statuses
            """)
    BigDecimal outstandingForDealer(@Param("bid") Long businessId, @Param("dealerId") Long dealerId,
                                    @Param("statuses") Collection<PurchaseStatus> statuses);

    /** Single grouped query to avoid N+1 balance lookups when listing all dealers. */
    @Query("""
            select p.dealer.id as dealerId, sum(p.total - p.amountPaid) as balance from Purchase p
            where p.businessId = :bid and p.status in :statuses
            group by p.dealer.id
            """)
    List<DealerBalance> outstandingByDealer(@Param("bid") Long businessId,
                                            @Param("statuses") Collection<PurchaseStatus> statuses);

    @Query("""
            select sum(p.total - p.amountPaid) from Purchase p
            where p.businessId = :bid and p.status in :statuses
            """)
    BigDecimal outstandingTotal(@Param("bid") Long businessId,
                                @Param("statuses") Collection<PurchaseStatus> statuses);
}
