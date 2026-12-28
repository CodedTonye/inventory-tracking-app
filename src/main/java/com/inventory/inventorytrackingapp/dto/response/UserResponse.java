package com.inventory.inventorytrackingapp.dto.response;

import com.inventory.inventorytrackingapp.data.entity.AppUser;
import com.inventory.inventorytrackingapp.data.enums.Role;
public record UserResponse(Long id, String name, String email, Role role, boolean active) {

    public static UserResponse from(AppUser u) {
        return new UserResponse(u.getId(), u.getName(), u.getEmail(), u.getRole(), u.isActive());
    }
}
