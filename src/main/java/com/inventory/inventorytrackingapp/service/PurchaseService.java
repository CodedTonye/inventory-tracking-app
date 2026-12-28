package com.inventory.inventorytrackingapp.service;

import com.inventory.inventorytrackingapp.util.Pages;
import com.inventory.inventorytrackingapp.util.Money;
import org.springframework.data.domain.Sort;
import com.inventory.inventorytrackingapp.data.entity.Dealer;
import com.inventory.inventorytrackingapp.data.entity.Product;
import com.inventory.inventorytrackingapp.data.entity.Purchase;
import com.inventory.inventorytrackingapp.data.entity.PurchaseItem;
import com.inventory.inventorytrackingapp.data.entity.PurchasePayment;
import com.inventory.inventorytrackingapp.data.enums.MovementType;
import com.inventory.inventorytrackingapp.data.enums.PurchaseStatus;
import com.inventory.inventorytrackingapp.data.repository.DealerRepository;
import com.inventory.inventorytrackingapp.data.repository.ProductRepository;
import com.inventory.inventorytrackingapp.data.repository.PurchaseRepository;
import com.inventory.inventorytrackingapp.dto.request.PaymentRequest;
import com.inventory.inventorytrackingapp.dto.request.PurchaseRequest;
import com.inventory.inventorytrackingapp.dto.request.ReceiveRequest;
import com.inventory.inventorytrackingapp.dto.response.PurchaseResponse;
import com.inventory.inventorytrackingapp.dto.response.PurchaseSummary;
import com.inventory.inventorytrackingapp.dto.response.ReceivablePurchaseResponse;
import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
@Service
@Transactional(readOnly = true)
public class PurchaseService {

    static final int MAX_RECEIVABLE = 500;
    private static final List<PurchaseStatus> RECEIVABLE = List.of(PurchaseStatus.ORDERED, PurchaseStatus.PARTIALLY_RECEIVED);

    private final PurchaseRepository purchases;
    private final DealerRepository dealers;
    private final ProductRepository products;
    private final InventoryService inventory;
    private final SettingsService settings;
    private final CurrentUser currentUser;

    @Autowired
    public PurchaseService(PurchaseRepository purchases, DealerRepository dealers, ProductRepository products,
                           InventoryService inventory, SettingsService settings, CurrentUser currentUser) {
        this.purchases = purchases;
        this.dealers = dealers;
        this.products = products;
        this.inventory = inventory;
        this.settings = settings;
        this.currentUser = currentUser;
    }

    public Page<PurchaseSummary> list(Pageable requested) {
        return list(null, null, null, null, requested);
    }

    public Page<PurchaseSummary> list(PurchaseStatus status, Long dealerId, LocalDate from, LocalDate to,
                                      Pageable requested) {
        Pageable pageable = Pages.restrict(requested, Set.of("id", "orderDate", "total", "status"), Sort.by(Sort.Direction.DESC, "id"));
        Long bid = currentUser.businessId();
        boolean filtered = status != null || dealerId != null || from != null || to != null;
        Page<Purchase> page = filtered
                ? purchases.search(bid, status, dealerId, from, to, pageable)
                : purchases.findAllWithDealer(bid, pageable);
        return page.map(PurchaseSummary::from);
    }

    /** Staff-safe list of open orders waiting for delivery at the door (no costs or payment balances). */
    public List<ReceivablePurchaseResponse> listReceivable() {
        return purchases.findByBusinessIdAndStatusInOrderByIdDesc(
                        currentUser.businessId(), RECEIVABLE, PageRequest.of(0, MAX_RECEIVABLE))
                .stream()
                .map(ReceivablePurchaseResponse::from)
                .toList();
    }

    public PurchaseResponse get(Long id) {
        return PurchaseResponse.from(find(id));
    }

    @Transactional
    public PurchaseResponse create(PurchaseRequest request) {
        Long bid = currentUser.businessId();
        Dealer dealer = dealers.findByIdAndBusinessId(request.dealerId(), bid)
                .orElseThrow(() -> new NotFoundException("Dealer", request.dealerId()));
        if (!dealer.isActive()) {
            throw new BusinessRuleException("Dealer " + dealer.getName() + " is archived and cannot receive new orders");
        }

        Set<Long> productIds = request.items().stream().map(PurchaseRequest.Item::productId)
                .collect(Collectors.toSet());
        Map<Long, Product> byId = products.findByBusinessIdAndIdIn(bid, productIds).stream()
                .collect(Collectors.toMap(Product::getId, Function.identity()));

        Purchase purchase = new Purchase();
        purchase.setBusinessId(bid);
        purchase.setDealer(dealer);
        purchase.setRefNo(request.refNo() == null || request.refNo().isBlank() ? null : request.refNo().trim());
        purchase.setOrderDate(request.orderDate() != null ? request.orderDate() : today(bid));
        purchase.setCreatedBy(currentUser.userId());

        for (PurchaseRequest.Item line : request.items()) {
            Product product = byId.get(line.productId());
            if (product == null) {
                throw new NotFoundException("Product", line.productId());
            }
            if (!product.isActive()) {
                throw new BusinessRuleException(product.getName() + " is archived and cannot be ordered");
            }
            PurchaseItem item = new PurchaseItem();
            item.setProduct(product);
            item.setQtyOrdered(line.quantity());
            item.setUnitCost(line.unitCost() != null ? line.unitCost() : product.getCostPrice());
            purchase.addItem(item);
        }
        purchase.recalculateTotal();
        Money.requireWithinLimit(purchase.getTotal(), "The order total");
        purchases.save(purchase);
        return PurchaseResponse.from(purchase);
    }

    /** Draft to Ordered: the order has been sent to the dealer. */
    @Transactional
    public PurchaseResponse place(Long id) {
        Purchase purchase = find(id);
        requireStatus(purchase, PurchaseStatus.DRAFT);
        purchase.setStatus(PurchaseStatus.ORDERED);
        return PurchaseResponse.from(purchase);
    }

    @Transactional
    public PurchaseResponse receive(Long id, ReceiveRequest request) {
        Long bid = currentUser.businessId();
        Purchase purchase = find(id);
        requireStatus(purchase, PurchaseStatus.ORDERED, PurchaseStatus.PARTIALLY_RECEIVED);

        Map<Long, PurchaseItem> itemsById = purchase.getItems().stream()
                .collect(Collectors.toMap(PurchaseItem::getId, Function.identity()));
        Set<Long> productIds = request.lines().stream().map(line -> {
            PurchaseItem item = itemsById.get(line.itemId());
            if (item == null) {
                throw new NotFoundException("Purchase line", line.itemId());
            }
            return item.getProduct().getId();
        }).collect(Collectors.toSet());

        // Lock the product rows first so stock changes are applied one at a time.
        Map<Long, Product> locked = inventory.lockProducts(bid, productIds);

        for (ReceiveRequest.Line line : request.lines()) {
            PurchaseItem item = itemsById.get(line.itemId());
            int remaining = item.getQtyOrdered() - item.getQtyReceived();
            if (line.quantity() > remaining) {
                throw new BusinessRuleException("Cannot receive %d of %s: only %d still expected"
                        .formatted(line.quantity(), item.getProduct().getName(), remaining));
            }
            item.setQtyReceived(item.getQtyReceived() + line.quantity());

            Product product = locked.get(item.getProduct().getId());
            inventory.record(product, MovementType.PURCHASE, line.quantity(), "PURCHASE", purchase.getId(),
                    "Received from " + purchase.getDealer().getName(), currentUser.userId());
            product.setCostPrice(item.getUnitCost());   // last purchase cost
            if (product.getQuantityOnHand() > product.getReferenceLevel()) {
                product.setReferenceLevel(product.getQuantityOnHand());   // new "full stock" mark
            }
        }

        boolean complete = purchase.getItems().stream().allMatch(i -> i.getQtyReceived() >= i.getQtyOrdered());
        purchase.setStatus(complete ? PurchaseStatus.RECEIVED : PurchaseStatus.PARTIALLY_RECEIVED);
        if (complete) {
            purchase.setReceivedDate(today(bid));
        }
        return PurchaseResponse.from(purchase);
    }

    @Transactional
    public PurchaseResponse pay(Long id, PaymentRequest request) {
        Purchase purchase = find(id);
        if (purchase.getStatus() == PurchaseStatus.DRAFT || purchase.getStatus() == PurchaseStatus.CANCELLED) {
            throw new BusinessRuleException("Payments can only be recorded on a placed order");
        }
        if (request.amount().compareTo(purchase.balance()) > 0) {
            throw new BusinessRuleException("The payment is more than the balance of " + purchase.balance());
        }
        PurchasePayment payment = new PurchasePayment();
        payment.setAmount(request.amount());
        payment.setMethod(request.method());
        payment.setPaidAt(Instant.now());
        purchase.addPayment(payment);
        return PurchaseResponse.from(purchase);
    }

    @Transactional
    public PurchaseResponse cancel(Long id) {
        Purchase purchase = find(id);
        requireStatus(purchase, PurchaseStatus.DRAFT, PurchaseStatus.ORDERED);
        if (purchase.getAmountPaid().signum() > 0) {
            throw new BusinessRuleException("Cannot cancel a purchase that already has payments recorded");
        }
        purchase.setStatus(PurchaseStatus.CANCELLED);
        return PurchaseResponse.from(purchase);
    }

    /**
     * Short-closes a partially received order when the remaining items will not be delivered.
     * Adjusts ordered quantities and total to what was actually received so dealer debt stays accurate.
     */
    @Transactional
    public PurchaseResponse close(Long id) {
        Long bid = currentUser.businessId();
        Purchase purchase = find(id);
        requireStatus(purchase, PurchaseStatus.PARTIALLY_RECEIVED);

        BigDecimal receivedTotal = purchase.getItems().stream()
                .map(i -> i.getUnitCost().multiply(BigDecimal.valueOf(i.getQtyReceived())))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        if (purchase.getAmountPaid().compareTo(receivedTotal) > 0) {
            throw new BusinessRuleException(
                    "Cannot short-close: amount already paid (%s) exceeds received goods total (%s)"
                            .formatted(purchase.getAmountPaid(), receivedTotal));
        }
        for (PurchaseItem item : purchase.getItems()) {
            item.setQtyOrdered(item.getQtyReceived());
        }
        purchase.recalculateTotal();
        purchase.setStatus(PurchaseStatus.RECEIVED);
        purchase.setReceivedDate(today(bid));
        return PurchaseResponse.from(purchase);
    }

    private LocalDate today(Long businessId) {
        LocalDate d = settings != null ? settings.today(businessId) : null;
        return d != null ? d : LocalDate.now();
    }

    private Purchase find(Long id) {
        return purchases.findByIdAndBusinessId(id, currentUser.businessId())
                .orElseThrow(() -> new NotFoundException("Purchase", id));
    }

    private void requireStatus(Purchase purchase, PurchaseStatus... allowed) {
        for (PurchaseStatus status : allowed) {
            if (purchase.getStatus() == status) {
                return;
            }
        }
        throw new BusinessRuleException("This purchase is " + purchase.getStatus() + " and cannot be changed that way");
    }
}
