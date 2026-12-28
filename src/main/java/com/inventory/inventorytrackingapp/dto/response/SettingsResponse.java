package com.inventory.inventorytrackingapp.dto.response;

import com.inventory.inventorytrackingapp.data.entity.Business;
import java.math.BigDecimal;
public record SettingsResponse(String name, String currency, String timezone, BigDecimal defaultLowStockPct) {

    public static SettingsResponse from(Business b) {
        return new SettingsResponse(b.getName(), b.getCurrency(), b.getTimezone(), b.getDefaultLowStockPct());
    }
}
