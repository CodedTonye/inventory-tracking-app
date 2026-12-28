package com.inventory.inventorytrackingapp.dto.request;

import com.inventory.inventorytrackingapp.data.enums.Role;
import com.inventory.inventorytrackingapp.util.ValidName;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record UserUpdateRequest(@NotBlank @ValidName String name, @NotNull Role role, @NotNull Boolean active) {
}
