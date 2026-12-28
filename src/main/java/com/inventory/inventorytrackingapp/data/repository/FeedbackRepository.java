package com.inventory.inventorytrackingapp.data.repository;

import com.inventory.inventorytrackingapp.data.entity.Feedback;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FeedbackRepository extends JpaRepository<Feedback, Long> {

    List<Feedback> findByBusinessIdOrderByCreatedAtDesc(Long businessId);

    List<Feedback> findAllByOrderByCreatedAtDesc();
}
