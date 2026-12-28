package com.inventory.inventorytrackingapp.data.repository;

import com.inventory.inventorytrackingapp.data.entity.Task;
import com.inventory.inventorytrackingapp.data.enums.TaskStatus;
import java.time.LocalDate;
import java.util.Collection;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
public interface TaskRepository extends JpaRepository<Task, Long> {

    Optional<Task> findByIdAndBusinessId(Long id, Long businessId);

    Page<Task> findByBusinessId(Long businessId, Pageable pageable);

    Page<Task> findByBusinessIdAndStatusIn(Long businessId, Collection<TaskStatus> statuses, Pageable pageable);

    long countByBusinessIdAndStatusIn(Long businessId, Collection<TaskStatus> statuses);

    long countByBusinessIdAndStatusInAndDueDateBefore(Long businessId, Collection<TaskStatus> statuses, LocalDate date);
}
