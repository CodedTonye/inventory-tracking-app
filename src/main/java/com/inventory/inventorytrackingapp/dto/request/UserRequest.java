package com.inventory.inventorytrackingapp.dto.request;

import com.inventory.inventorytrackingapp.data.enums.Role;
import com.inventory.inventorytrackingapp.util.NoSpaces;
import com.inventory.inventorytrackingapp.util.ValidName;
import com.inventory.inventorytrackingapp.util.ValidPasswordBytes;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UserRequest(
        @NotBlank @ValidName String name,
        @NotBlank @NoSpaces @Email
        @Pattern(regexp = "^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$", message = "must be a valid email address")
        @Size(max = 255) String email,
        // 72 bytes is BCrypt's limit: longer passwords would be silently truncated or fail.
        @NotBlank @NoSpaces @Size(min = 8, max = 72) @ValidPasswordBytes String password,
        @NotNull Role role) {
}
