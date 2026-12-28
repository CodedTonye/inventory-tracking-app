package com.inventory.inventorytrackingapp.dto.request;

import com.inventory.inventorytrackingapp.data.enums.Priority;
import com.inventory.inventorytrackingapp.data.enums.TaskType;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record TaskRequest(
        @NotNull TaskType type,
        @NotBlank @Size(max = 255) String title,
        @Size(max = 5000) String description,
        Priority priority,
        LocalDate dueDate,
        Long dealerId,
        Long productId,
        @Min(1) @Max(1_000_000) Integer quantity,
        Long assigneeId) {
}
