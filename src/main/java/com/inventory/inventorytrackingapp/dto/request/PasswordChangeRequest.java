package com.inventory.inventorytrackingapp.dto.request;

import com.inventory.inventorytrackingapp.util.NoSpaces;
import com.inventory.inventorytrackingapp.util.ValidPasswordBytes;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PasswordChangeRequest(
        @NotBlank @NoSpaces @Size(max = 256) String currentPassword,
        @NotBlank @NoSpaces @Size(min = 8, max = 72) @ValidPasswordBytes String newPassword) {
}
