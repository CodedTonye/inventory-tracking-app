package com.inventory.inventorytrackingapp.service;

import com.inventory.inventorytrackingapp.util.Pages;
import com.inventory.inventorytrackingapp.util.Money;
import org.springframework.data.domain.Sort;
import java.util.Set;
import com.inventory.inventorytrackingapp.data.entity.Product;
import com.inventory.inventorytrackingapp.data.entity.Sale;
import com.inventory.inventorytrackingapp.data.entity.SaleItem;
import com.inventory.inventorytrackingapp.data.entity.SalePayment;
import com.inventory.inventorytrackingapp.data.enums.MovementType;
import com.inventory.inventorytrackingapp.data.enums.Role;
import com.inventory.inventorytrackingapp.data.enums.SaleStatus;
import com.inventory.inventorytrackingapp.data.repository.SaleRepository;
import com.inventory.inventorytrackingapp.dto.request.PaymentRequest;
import com.inventory.inventorytrackingapp.dto.request.ReturnRequest;
import com.inventory.inventorytrackingapp.dto.request.SaleRequest;
import com.inventory.inventorytrackingapp.dto.response.SaleResponse;
import com.inventory.inventorytrackingapp.dto.response.SaleSummary;
import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
@Service
@Transactional(readOnly = true)
public class SaleService {

    private final SaleRepository sales;
    private final InventoryService inventory;
    private final CurrentUser currentUser;

    public SaleService(SaleRepository sales, InventoryService inventory, CurrentUser currentUser) {
        this.sales = sales;
        this.inventory = inventory;
        this.currentUser = currentUser;
    }

    public Page<SaleSummary> list(Pageable requested) {
        return list(null, null, null, null, requested);
    }

    public Page<SaleSummary> list(SaleStatus status, Instant from, Instant to, String customer, Pageable requested) {
        Pageable pageable = Pages.restrict(requested, Set.of("id", "soldAt", "total", "status"), Sort.by(Sort.Direction.DESC, "id"));
        Long bid = currentUser.businessId();
        String customerFilter = blankToNull(customer);
        boolean filtered = status != null || from != null || to != null || customerFilter != null;
        Page<Sale> page = filtered
                ? sales.search(bid, status, from, to, customerFilter, pageable)
                : sales.findByBusinessId(bid, pageable);
        return page.map(SaleSummary::from);
    }

    public SaleResponse get(Long id) {
        return SaleResponse.from(find(id));
    }

    /**
     * One transaction does everything: lock the products, price the items, save the sale,
     * reduce the stock, write the ledger, check the alert rule. If any step fails
     * (for example not enough stock) nothing is saved.
     */
    @Transactional
    public SaleResponse checkout(SaleRequest request) {
        return checkout(request, null);
    }

    /**
     * With an idempotency key, sending the same checkout again (a double click, a retry after a network
     * timeout) returns the sale that was already made instead of selling twice. Keys are per business.
     */
    @Transactional
    public SaleResponse checkout(SaleRequest request, String idempotencyKey) {
        Long bid = currentUser.businessId();
        Long uid = currentUser.userId();
        String key = cleanKey(idempotencyKey);
        if (key != null) {
            Optional<Sale> already = sales.findByBusinessIdAndIdempotencyKey(bid, key);
            if (already.isPresent()) {
                return SaleResponse.from(already.get());
            }
        }
        Map<Long, Product> locked = inventory.lockProducts(bid,
                request.items().stream().map(SaleRequest.Item::productId).toList());

        Sale sale = new Sale();
        sale.setBusinessId(bid);
        sale.setCreatedBy(uid);
        sale.setIdempotencyKey(key);
        sale.setSoldAt(Instant.now());
        sale.setCustomerName(blankToNull(request.customerName()));

        BigDecimal subtotal = BigDecimal.ZERO;
        boolean priceOverridden = false;
        for (SaleRequest.Item line : request.items()) {
            Product product = locked.get(line.productId());
            if (!product.isActive()) {
                throw new BusinessRuleException(product.getName() + " is archived and cannot be sold");
            }
            BigDecimal unitPrice = line.unitPrice() != null ? line.unitPrice() : product.getSellingPrice();
            if (line.unitPrice() != null && line.unitPrice().compareTo(product.getSellingPrice()) != 0) {
                priceOverridden = true;
            }
            SaleItem item = new SaleItem();
            item.setProductId(product.getId());
            item.setProductName(product.getName());
            item.setQuantity(line.quantity());
            item.setUnitPrice(unitPrice);
            item.setUnitCost(product.getCostPrice());
            sale.addItem(item);
            subtotal = subtotal.add(item.lineTotal());
        }

        Money.requireWithinLimit(subtotal, "The sale amount");
        BigDecimal discount = request.discount() != null ? request.discount() : BigDecimal.ZERO;
        if (priceOverridden || discount.signum() > 0) {
            requireManagerUp("Only managers or owners can override prices or apply discounts");
        }
        if (discount.compareTo(subtotal) > 0) {
            throw new BusinessRuleException("The discount is bigger than the sale amount");
        }
        sale.setDiscount(discount);
        sale.setTotal(subtotal.subtract(discount));

        BigDecimal paid = request.amountPaid() != null ? request.amountPaid() : sale.getTotal();
        if (paid.compareTo(sale.getTotal()) > 0) {
            throw new BusinessRuleException("The amount paid is more than the total of " + sale.getTotal());
        }
        if (paid.compareTo(sale.getTotal()) < 0 && sale.getCustomerName() == null) {
            throw new BusinessRuleException("A customer name is required when the sale is not paid in full");
        }
        if (paid.signum() > 0) {
            if (request.paymentMethod() == null) {
                throw new BusinessRuleException("A payment method is required when money is received");
            }
            SalePayment payment = new SalePayment();
            payment.setAmount(paid);
            payment.setMethod(request.paymentMethod());
            payment.setPaidAt(sale.getSoldAt());
            sale.addPayment(payment);
        }

        sales.save(sale);   // assigns the id used for the receipt number and the ledger reference
        sale.setReceiptNo("R" + String.format("%06d", sale.getId()));

        for (SaleItem item : sale.getItems()) {
            inventory.record(locked.get(item.getProductId()), MovementType.SALE, -item.getQuantity(),
                    "SALE", sale.getId(), null, uid);
        }
        return SaleResponse.from(sale);
    }

    /** Collects money from a customer who bought on credit. */
    @Transactional
    public SaleResponse pay(Long id, PaymentRequest request) {
        Sale sale = find(id);
        if (sale.getStatus() != SaleStatus.COMPLETED) {
            throw new BusinessRuleException("Payments can only be recorded on a completed sale");
        }
        if (request.amount().compareTo(sale.balance()) > 0) {
            throw new BusinessRuleException("The payment is more than the balance of " + sale.balance());
        }
        SalePayment payment = new SalePayment();
        payment.setAmount(request.amount());
        payment.setMethod(request.method());
        payment.setPaidAt(Instant.now());
        sale.addPayment(payment);
        return SaleResponse.from(sale);
    }

    /** Cancels a sale and puts remaining unreturned goods back in stock. The sale stays on record as VOIDED. */
    @Transactional
    public SaleResponse voidSale(Long id, String reason) {
        Long bid = currentUser.businessId();
        Sale sale = find(id);
        if (sale.getStatus() != SaleStatus.COMPLETED) {
            throw new BusinessRuleException("This sale is already " + sale.getStatus());
        }
        Map<Long, Product> locked = inventory.lockProducts(bid,
                sale.getItems().stream().map(SaleItem::getProductId).toList());
        for (SaleItem item : sale.getItems()) {
            int remaining = item.getQuantity() - item.getQtyReturned();
            if (remaining > 0) {
                inventory.record(locked.get(item.getProductId()), MovementType.RETURN, remaining,
                        "SALE_VOID", sale.getId(), reason.trim(), currentUser.userId());
            }
        }
        if (sale.getAmountPaid().signum() > 0) {
            sale.setRefundedAmount(sale.getRefundedAmount().add(sale.getAmountPaid()));
            sale.setAmountPaid(BigDecimal.ZERO);
        }
        sale.setStatus(SaleStatus.VOIDED);
        sale.setVoidReason(reason.trim());
        return SaleResponse.from(sale);
    }

    /**
     * Processes a partial or full customer return on a completed sale.
     * Returns stock to inventory, reduces the sale total, tracks any refund owed, and marks
     * the sale RETURNED once all items have been returned.
     */
    @Transactional
    public SaleResponse returnItems(Long id, ReturnRequest request) {
        Long bid = currentUser.businessId();
        Sale sale = find(id);
        if (sale.getStatus() != SaleStatus.COMPLETED) {
            throw new BusinessRuleException("Returns can only be processed on a completed sale");
        }
        Map<Long, SaleItem> itemsById = sale.getItems().stream()
                .collect(Collectors.toMap(SaleItem::getId, Function.identity()));
        Set<Long> productIds = request.lines().stream().map(line -> {
            SaleItem item = itemsById.get(line.itemId());
            if (item == null) {
                throw new NotFoundException("Sale item", line.itemId());
            }
            return item.getProductId();
        }).collect(Collectors.toSet());

        Map<Long, Product> locked = inventory.lockProducts(bid, productIds);
        BigDecimal returnedValue = BigDecimal.ZERO;
        String trimmedReason = request.reason().trim();

        for (ReturnRequest.Line line : request.lines()) {
            SaleItem item = itemsById.get(line.itemId());
            int remaining = item.getQuantity() - item.getQtyReturned();
            if (line.quantity() > remaining) {
                throw new BusinessRuleException("Cannot return %d of %s: only %d still returnable"
                        .formatted(line.quantity(), item.getProductName(), remaining));
            }
            item.setQtyReturned(item.getQtyReturned() + line.quantity());
            inventory.record(locked.get(item.getProductId()), MovementType.RETURN, line.quantity(),
                    "SALE_RETURN", sale.getId(), trimmedReason, currentUser.userId());
            returnedValue = returnedValue.add(item.getUnitPrice().multiply(BigDecimal.valueOf(line.quantity())));
        }

        BigDecimal newTotal = sale.getTotal().subtract(returnedValue).max(BigDecimal.ZERO);
        sale.setTotal(newTotal);
        if (sale.getAmountPaid().compareTo(newTotal) > 0) {
            BigDecimal refund = sale.getAmountPaid().subtract(newTotal);
            sale.setAmountPaid(newTotal);
            sale.setRefundedAmount(sale.getRefundedAmount().add(refund));
        }
        boolean allReturned = sale.getItems().stream().allMatch(i -> i.getQtyReturned() >= i.getQuantity());
        if (allReturned) {
            sale.setStatus(SaleStatus.RETURNED);
        }
        return SaleResponse.from(sale);
    }

    private void requireManagerUp(String message) {
        String role = currentUser.role();
        if (!Role.OWNER.name().equals(role) && !Role.MANAGER.name().equals(role)) {
            throw new AccessDeniedException(message);
        }
    }

    private static String cleanKey(String key) {
        if (key == null || key.isBlank()) {
            return null;
        }
        String trimmed = key.trim();
        if (trimmed.length() > 64) {
            throw new BusinessRuleException("The Idempotency-Key must be at most 64 characters");
        }
        return trimmed;
    }

    private Sale find(Long id) {
        return sales.findByIdAndBusinessId(id, currentUser.businessId())
                .orElseThrow(() -> new NotFoundException("Sale", id));
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
