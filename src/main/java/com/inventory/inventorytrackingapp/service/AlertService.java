package com.inventory.inventorytrackingapp.service;

import com.inventory.inventorytrackingapp.data.entity.Business;
import com.inventory.inventorytrackingapp.data.entity.Product;
import com.inventory.inventorytrackingapp.data.enums.NotificationType;
import com.inventory.inventorytrackingapp.data.repository.BusinessRepository;
import com.inventory.inventorytrackingapp.data.repository.ProductRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashSet;
import java.util.Set;
import org.springframework.data.domain.PageRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
/**
 * The low-stock rule from the brief:
 *   alert when quantity_on_hand <= reference_level x percentage / 100
 * One alert per low period: the product's lowStockAlerted flag stays true until it is restocked.
 */
@Service
public class AlertService {

    private static final Logger log = LoggerFactory.getLogger(AlertService.class);

    private final SettingsService settings;
    private final NotificationService notifications;
    private final ProductRepository products;
    private final BusinessRepository businesses;
    private final TransactionTemplate perBusinessTx;

    @Autowired
    public AlertService(SettingsService settings, NotificationService notifications,
                        ProductRepository products, BusinessRepository businesses,
                        PlatformTransactionManager txManager) {
        this.settings = settings;
        this.notifications = notifications;
        this.products = products;
        this.businesses = businesses;
        if (txManager != null) {
            TransactionTemplate template = new TransactionTemplate(txManager);
            template.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
            this.perBusinessTx = template;
        } else {
            this.perBusinessTx = null;
        }
    }

    /** Constructor for unit tests without a Spring transaction manager. */
    AlertService(SettingsService settings, NotificationService notifications,
                 ProductRepository products, BusinessRepository businesses) {
        this.settings = settings;
        this.notifications = notifications;
        this.products = products;
        this.businesses = businesses;
        this.perBusinessTx = null;
    }

    /**
     * Call this after any change to a product's stock or alert settings.
     * Must run inside the caller's transaction so the flag change commits with the stock change.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void evaluate(Product product, int previousQuantity) {
        BigDecimal defaultPct = settings.defaultLowStockPct(product.getBusinessId());
        boolean low = product.isLowStock(defaultPct);

        if (low && !product.isLowStockAlerted()) {
            product.setLowStockAlerted(true);
            raise(product, defaultPct);
        } else if (low && previousQuantity > 0 && product.getQuantityOnHand() == 0) {
            // Already low, and now completely out: escalate once.
            raise(product, defaultPct);
        } else if (!low && product.isLowStockAlerted()) {
            product.setLowStockAlerted(false);   // restocked: the next drop will alert again
        }
    }

    /**
     * Checks expiration rules (starting 1 year before expiry).
     * Raises one alert per expiry window and resets if a fresh batch with a later expiry date is saved.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void evaluateExpiry(Product product, LocalDate today) {
        if (!product.isActive()) {
            return;
        }
        boolean needsAlert = product.needsExpiryAlert(today);
        if (needsAlert && !product.isExpiryAlerted()) {
            product.setExpiryAlerted(true);
            raiseExpiry(product, today);
        } else if (!needsAlert && product.isExpiryAlerted()) {
            product.setExpiryAlerted(false);
        }
    }

    /**
     * Safety net: catches products that became "low" because settings changed, and checks
     * products entering the 1-year expiration window every day.
     * Each business runs in its own isolated transaction so a conflict or error in one
     * tenant never rolls back or blocks alerts for other tenants.
     */
    public void runDailyCheck() {
        int checked = 0;
        for (Business business : businesses.findAll()) {
            try {
                checked += perBusinessTx != null
                        ? perBusinessTx.execute(status -> checkBusiness(business))
                        : checkBusiness(business);
            } catch (RuntimeException ex) {
                log.error("Daily stock check failed for business {}", business.getId(), ex);
            }
        }
        log.info("Daily stock check finished, {} products examined", checked);
    }

    private int checkBusiness(Business business) {
        int count = 0;
        Set<Product> candidates = new LinkedHashSet<>(
                products.findLowStock(business.getId(), business.getDefaultLowStockPct()));
        candidates.addAll(products.findByBusinessIdAndLowStockAlertedTrue(business.getId()));
        for (Product product : candidates) {
            evaluate(product, product.getQuantityOnHand());
            count++;
        }

        LocalDate today = LocalDate.now(ZoneId.of(business.getTimezone()));
        LocalDate cutoff = today.plusMonths(Product.EXPIRY_ALERT_MONTHS);
        Set<Product> expiryCandidates = new LinkedHashSet<>(
                products.findExpiring(business.getId(), cutoff, PageRequest.of(0, 1000)));
        expiryCandidates.addAll(products.findByBusinessIdAndExpiryAlertedTrue(business.getId()));
        for (Product product : expiryCandidates) {
            evaluateExpiry(product, today);
            count++;
        }
        return count;
    }

    private void raise(Product product, BigDecimal defaultPct) {
        boolean out = product.getQuantityOnHand() == 0;
        String message = out
                ? "Out of stock: %s (%s) has none left.".formatted(product.getName(), product.getSku())
                : "Low stock: %s (%s) has %d %s left (alert level %d).".formatted(product.getName(),
                        product.getSku(), product.getQuantityOnHand(), product.getUnit(),
                        product.lowStockThreshold(defaultPct));
        notifications.create(product.getBusinessId(), product.getId(),
                out ? NotificationType.OUT_OF_STOCK : NotificationType.LOW_STOCK, message);
    }

    private void raiseExpiry(Product product, LocalDate today) {
        boolean expired = product.isExpired(today);
        Long days = product.daysUntilExpiry(today);
        String message = expired
                ? "Expired product: %s (%s) expired on %s.".formatted(
                        product.getName(), product.getSku(), product.getExpiryDate())
                : "Expiring soon: %s (%s) expires on %s (%d days left).".formatted(
                        product.getName(), product.getSku(), product.getExpiryDate(), days != null ? days : 0L);
        notifications.create(product.getBusinessId(), product.getId(),
                expired ? NotificationType.EXPIRED : NotificationType.EXPIRING_SOON, message);
    }
}
