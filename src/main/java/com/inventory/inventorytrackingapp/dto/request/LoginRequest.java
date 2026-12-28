package com.inventory.inventorytrackingapp.dto.request;

import com.inventory.inventorytrackingapp.util.NoSpaces;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LoginRequest(
        @NotBlank @NoSpaces @Size(max = 255) String email,
        @NotBlank @NoSpaces @Size(max = 256) String password) {
}
