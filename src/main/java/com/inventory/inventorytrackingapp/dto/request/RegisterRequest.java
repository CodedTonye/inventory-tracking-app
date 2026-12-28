package com.inventory.inventorytrackingapp.dto.request;

import com.inventory.inventorytrackingapp.util.NoSpaces;
import com.inventory.inventorytrackingapp.util.ValidName;
import com.inventory.inventorytrackingapp.util.ValidPasswordBytes;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record RegisterRequest(
        @NotBlank @ValidName String businessName,
        @NotBlank @NoSpaces @Size(min = 3, max = 3) String currency,   // NGN only
        @NoSpaces @Size(max = 64) String timezone,                     // optional, e.g. Africa/Lagos; default UTC
        @NotBlank @ValidName String ownerName,
        @NotBlank @NoSpaces @Email
        @Pattern(regexp = "^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$", message = "must be a valid email address")
        @Size(max = 255) String email,
        @NotBlank @NoSpaces @Size(min = 8, max = 72) @ValidPasswordBytes String password) {
}
