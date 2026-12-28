package com.inventory.inventorytrackingapp.dto.response;

import com.inventory.inventorytrackingapp.data.entity.Task;
import com.inventory.inventorytrackingapp.data.enums.Priority;
import com.inventory.inventorytrackingapp.data.enums.TaskStatus;
import com.inventory.inventorytrackingapp.data.enums.TaskType;
import java.time.LocalDate;
public record TaskResponse(Long id, TaskType type, String title, String description, TaskStatus status,
                           Priority priority, LocalDate dueDate, Long dealerId, Long productId, Integer quantity,
                           Long assigneeId, boolean overdue) {

    public static TaskResponse from(Task t, LocalDate today) {
        boolean overdue = TaskStatus.OPEN.contains(t.getStatus()) && t.getDueDate() != null
                && t.getDueDate().isBefore(today);
        return new TaskResponse(t.getId(), t.getType(), t.getTitle(), t.getDescription(), t.getStatus(),
                t.getPriority(), t.getDueDate(), t.getDealerId(), t.getProductId(), t.getQuantity(),
                t.getAssigneeId(), overdue);
    }
}
