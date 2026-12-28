package com.inventory.inventorytrackingapp.service;

import com.inventory.inventorytrackingapp.data.entity.Business;
import com.inventory.inventorytrackingapp.data.entity.Product;
import com.inventory.inventorytrackingapp.data.enums.PurchaseStatus;
import com.inventory.inventorytrackingapp.data.enums.TaskStatus;
import com.inventory.inventorytrackingapp.data.repository.BusinessRepository;
import com.inventory.inventorytrackingapp.data.repository.NotificationRepository;
import com.inventory.inventorytrackingapp.data.repository.ProductRepository;
import com.inventory.inventorytrackingapp.data.repository.PurchaseRepository;
import com.inventory.inventorytrackingapp.data.repository.SaleRepository;
import com.inventory.inventorytrackingapp.data.repository.TaskRepository;
import com.inventory.inventorytrackingapp.dto.response.DashboardResponse;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
/** Numbers for the home screen. Every figure is one small query. */
@Service
@Transactional(readOnly = true)
public class DashboardService {

    private final BusinessRepository businesses;
    private final ProductRepository products;
    private final SaleRepository sales;
    private final PurchaseRepository purchases;
    private final TaskRepository tasks;
    private final NotificationRepository notifications;
    private final CurrentUser currentUser;

    public DashboardService(BusinessRepository businesses, ProductRepository products, SaleRepository sales,
                            PurchaseRepository purchases, TaskRepository tasks,
                            NotificationRepository notifications, CurrentUser currentUser) {
        this.businesses = businesses;
        this.products = products;
        this.sales = sales;
        this.purchases = purchases;
        this.tasks = tasks;
        this.notifications = notifications;
        this.currentUser = currentUser;
    }

    public DashboardResponse get() {
        Long bid = currentUser.businessId();
        Business business = businesses.findById(bid).orElseThrow(() -> new NotFoundException("Business", bid));

        // "Today" and "this month" follow the business's own time zone, not the server's.
        ZoneId zone = ZoneId.of(business.getTimezone());
        LocalDate today = LocalDate.now(zone);
        Instant startOfDay = today.atStartOfDay(zone).toInstant();
        Instant startOfTomorrow = today.plusDays(1).atStartOfDay(zone).toInstant();
        Instant startOfMonth = today.withDayOfMonth(1).atStartOfDay(zone).toInstant();

        return new DashboardResponse(
                orZero(sales.sumTotal(bid, startOfDay, startOfTomorrow)),
                orZero(sales.sumTotal(bid, startOfMonth, startOfTomorrow)),
                orZero(products.stockValue(bid)),
                Math.toIntExact(products.countLowStock(bid, business.getDefaultLowStockPct())),
                products.countByBusinessIdAndActiveTrueAndQuantityOnHand(bid, 0),
                products.countExpiring(bid, today.plusMonths(Product.EXPIRY_ALERT_MONTHS)),
                orZero(purchases.outstandingTotal(bid, PurchaseStatus.OWING)),
                orZero(sales.outstandingTotal(bid)),
                tasks.countByBusinessIdAndStatusIn(bid, TaskStatus.OPEN),
                tasks.countByBusinessIdAndStatusInAndDueDateBefore(bid, TaskStatus.OPEN, today),
                notifications.countByBusinessIdAndSeenFalse(bid));
    }

    private static BigDecimal orZero(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }
}
