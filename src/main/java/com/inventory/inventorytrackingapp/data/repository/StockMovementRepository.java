package com.inventory.inventorytrackingapp.data.repository;

import com.inventory.inventorytrackingapp.data.entity.StockMovement;
import com.inventory.inventorytrackingapp.data.enums.MovementType;
import java.time.Instant;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
public interface StockMovementRepository extends JpaRepository<StockMovement, Long> {

    Page<StockMovement> findByBusinessIdOrderByIdDesc(Long businessId, Pageable pageable);

    Page<StockMovement> findByBusinessIdAndProductIdOrderByIdDesc(Long businessId, Long productId, Pageable pageable);

    @Query("""
            select m from StockMovement m
            where m.businessId = :bid
              and (:productId is null or m.productId = :productId)
              and (:type is null or m.type = :type)
              and (:from is null or m.createdAt >= :from)
              and (:to is null or m.createdAt < :to)
            order by m.id desc
            """)
    Page<StockMovement> search(@Param("bid") Long businessId, @Param("productId") Long productId,
                               @Param("type") MovementType type, @Param("from") Instant from,
                               @Param("to") Instant to, Pageable pageable);

    @Query("""
            select m from StockMovement m
            where m.businessId = :bid
              and (:productId is null or m.productId = :productId)
              and (:type is null or m.type = :type)
              and (:from is null or m.createdAt >= :from)
              and (:to is null or m.createdAt < :to)
            order by m.id desc
            """)
    List<StockMovement> findForExport(@Param("bid") Long businessId, @Param("productId") Long productId,
                                      @Param("type") MovementType type, @Param("from") Instant from,
                                      @Param("to") Instant to, Pageable pageable);
}
