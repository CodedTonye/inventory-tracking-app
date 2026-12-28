package com.inventory.inventorytrackingapp.dto.request;

import com.inventory.inventorytrackingapp.data.enums.TaskStatus;
import jakarta.validation.constraints.NotNull;
public record TaskStatusRequest(@NotNull TaskStatus status) {
}
