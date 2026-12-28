package com.inventory.inventorytrackingapp.service;

import com.inventory.inventorytrackingapp.util.Pages;
import org.springframework.data.domain.Sort;
import com.inventory.inventorytrackingapp.data.entity.Product;
import com.inventory.inventorytrackingapp.data.entity.StockMovement;
import com.inventory.inventorytrackingapp.data.enums.MovementType;
import com.inventory.inventorytrackingapp.data.repository.ProductRepository;
import com.inventory.inventorytrackingapp.data.repository.StockMovementRepository;
import com.inventory.inventorytrackingapp.dto.request.AdjustmentRequest;
import com.inventory.inventorytrackingapp.dto.response.MovementResponse;
import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
/**
 * The only class allowed to change a product's quantity. Every change writes a ledger row
 * and re-checks the low-stock rule, so purchases, sales and adjustments all behave the same.
 */
@Service
public class InventoryService {

    /** No product may hold more than this; it also keeps the int arithmetic safe. */
    static final long MAX_STOCK = 1_000_000_000L;

    private final StockMovementRepository movements;
    private final AlertService alerts;
    private final ProductRepository products;
    private final CurrentUser currentUser;

    public InventoryService(StockMovementRepository movements, AlertService alerts,
                            ProductRepository products, CurrentUser currentUser) {
        this.movements = movements;
        this.alerts = alerts;
        this.products = products;
        this.currentUser = currentUser;
    }

    /**
     * Applies a signed change to the product and records it.
     * MANDATORY: the caller must already have a transaction, so the quantity, the ledger row,
     * the sale or purchase and the alert flag all commit together or not at all.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public StockMovement record(Product product, MovementType type, int change,
                                String referenceType, Long referenceId, String reason, Long userId) {
        int previous = product.getQuantityOnHand();
        long updated = (long) previous + change;
        if (updated < 0) {
            throw new BusinessRuleException("Not enough stock for %s (%s): %d available, %d requested"
                    .formatted(product.getName(), product.getSku(), previous, -change));
        }
        if (updated > MAX_STOCK) {
            throw new BusinessRuleException("Stock of %s (%s) cannot exceed %d units"
                    .formatted(product.getName(), product.getSku(), MAX_STOCK));
        }
        product.setQuantityOnHand((int) updated);

        StockMovement movement = new StockMovement();
        movement.setBusinessId(product.getBusinessId());
        movement.setProductId(product.getId());
        movement.setType(type);
        movement.setQuantityChange(change);
        movement.setQuantityAfter((int) updated);
        movement.setReferenceType(referenceType);
        movement.setReferenceId(referenceId);
        movement.setReason(reason);
        movement.setCreatedBy(userId);
        movements.save(movement);

        alerts.evaluate(product, previous);
        return movement;
    }

    /** Locks and loads the products of one business; fails if any id is unknown to this business. */
    @Transactional(propagation = Propagation.MANDATORY)
    public Map<Long, Product> lockProducts(Long businessId, Collection<Long> productIds) {
        Set<Long> ids = Set.copyOf(productIds);
        List<Product> locked = products.lockAll(businessId, ids);
        Map<Long, Product> byId = locked.stream()
                .collect(Collectors.toMap(Product::getId, p -> p, (a, b) -> a, LinkedHashMap::new));
        for (Long id : ids) {
            if (!byId.containsKey(id)) {
                throw new NotFoundException("Product", id);
            }
        }
        return byId;
    }

    @Transactional
    public MovementResponse adjust(AdjustmentRequest request) {
        if (request.delta() == 0) {
            throw new BusinessRuleException("The adjustment must not be zero");
        }
        Long businessId = currentUser.businessId();
        Product product = lockProducts(businessId, List.of(request.productId())).get(request.productId());
        StockMovement movement = record(product, MovementType.ADJUSTMENT, request.delta(), "ADJUSTMENT", null,
                request.reason().trim(), currentUser.userId());
        return MovementResponse.from(movement);
    }

    @Transactional(readOnly = true)
    public Page<MovementResponse> history(Long productId, Pageable requested) {
        return history(productId, null, null, null, requested);
    }

    @Transactional(readOnly = true)
    public Page<MovementResponse> history(Long productId, MovementType type, java.time.Instant from,
                                          java.time.Instant to, Pageable requested) {
        Long businessId = currentUser.businessId();
        Pageable pageable = Pages.restrict(requested, Set.of(), Sort.unsorted());   // newest first, set by the query
        Page<StockMovement> page;
        if (type != null || from != null || to != null) {
            page = movements.search(businessId, productId, type, from, to, pageable);
        } else {
            page = productId == null
                    ? movements.findByBusinessIdOrderByIdDesc(businessId, pageable)
                    : movements.findByBusinessIdAndProductIdOrderByIdDesc(businessId, productId, pageable);
        }
        return page.map(MovementResponse::from);
    }
}
