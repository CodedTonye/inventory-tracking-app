package com.inventory.inventorytrackingapp.data.repository;

import com.inventory.inventorytrackingapp.data.entity.Notification;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
public interface NotificationRepository extends JpaRepository<Notification, Long> {

    Page<Notification> findByBusinessIdOrderByIdDesc(Long businessId, Pageable pageable);

    Page<Notification> findByBusinessIdAndSeenFalseOrderByIdDesc(Long businessId, Pageable pageable);

    Optional<Notification> findByIdAndBusinessId(Long id, Long businessId);

    long countByBusinessIdAndSeenFalse(Long businessId);

    @Modifying
    @Query("update Notification n set n.seen = true where n.businessId = :bid and n.seen = false")
    int markAllSeen(@Param("bid") Long businessId);
}
