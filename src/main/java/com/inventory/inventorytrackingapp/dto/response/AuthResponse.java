package com.inventory.inventorytrackingapp.dto.response;
public record AuthResponse(String accessToken, String tokenType, long expiresInSeconds, UserResponse user) {
}
