package com.inventory.inventorytrackingapp.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record DealerRequest(
        @NotBlank @Size(max = 255) String name,
        @Size(max = 50) String phone,
        @Email @Size(max = 255) String email,
        @Size(max = 500) String address,
        @Size(max = 255) String paymentTerms,
        @Size(max = 5000) String notes) {
}
