package com.inventory.inventorytrackingapp.dto.response;

import java.math.BigDecimal;
public record DashboardResponse(BigDecimal salesToday, BigDecimal salesThisMonth, BigDecimal stockValue,
                                int lowStockProducts, long outOfStockProducts, long expiringProducts,
                                BigDecimal owedToDealers, BigDecimal owedByCustomers, long openTasks,
                                long overdueTasks, long unseenNotifications) {
}
