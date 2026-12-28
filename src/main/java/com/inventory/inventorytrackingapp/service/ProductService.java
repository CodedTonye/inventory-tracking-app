package com.inventory.inventorytrackingapp.service;

import com.inventory.inventorytrackingapp.data.entity.Product;
import com.inventory.inventorytrackingapp.data.enums.MovementType;
import com.inventory.inventorytrackingapp.data.repository.DealerRepository;
import com.inventory.inventorytrackingapp.data.repository.ProductRepository;
import com.inventory.inventorytrackingapp.dto.request.ProductRequest;
import com.inventory.inventorytrackingapp.dto.response.ProductResponse;
import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import com.inventory.inventorytrackingapp.exception.ConflictException;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import com.inventory.inventorytrackingapp.util.Pages;
import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class ProductService {

    /** Upper limit for unpaged watchlist queries. */
    static final int MAX_LIST = 500;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final ProductRepository products;
    private final DealerRepository dealers;
    private final SettingsService settings;
    private final InventoryService inventory;
    private final AlertService alerts;
    private final CurrentUser currentUser;

    public ProductService(ProductRepository products, DealerRepository dealers, SettingsService settings,
                          InventoryService inventory, AlertService alerts, CurrentUser currentUser) {
        this.products = products;
        this.dealers = dealers;
        this.settings = settings;
        this.inventory = inventory;
        this.alerts = alerts;
        this.currentUser = currentUser;
    }

    public Page<ProductResponse> list(String query, Pageable requested) {
        Long bid = currentUser.businessId();
        Pageable pageable = Pages.restrict(requested,
                Set.of("id", "name", "sku", "category", "sellingPrice", "costPrice", "quantityOnHand", "expiryDate"),
                Sort.by("name"));
        BigDecimal pct = settings.defaultLowStockPct(bid);
        LocalDate today = today(bid);
        Page<Product> page = (query == null || query.isBlank())
                ? products.findByBusinessIdAndActiveTrue(bid, pageable)
                : products.search(bid, query.trim(), pageable);
        return page.map(p -> ProductResponse.from(p, pct, today));
    }

    public ProductResponse get(Long id) {
        Long bid = currentUser.businessId();
        return ProductResponse.from(findActiveOrTrashed(id, bid), settings.defaultLowStockPct(bid), today(bid));
    }

    public List<ProductResponse> lowStock() {
        Long bid = currentUser.businessId();
        BigDecimal pct = settings.defaultLowStockPct(bid);
        LocalDate today = today(bid);
        return products.findLowStock(bid, pct, PageRequest.of(0, MAX_LIST)).stream()
                .map(p -> ProductResponse.from(p, pct, today)).toList();
    }

    /** Active products expiring within 1 year (or already expired), ordered soonest first. */
    public List<ProductResponse> expiring() {
        Long bid = currentUser.businessId();
        BigDecimal pct = settings.defaultLowStockPct(bid);
        LocalDate today = today(bid);
        LocalDate cutoff = today.plusMonths(Product.EXPIRY_ALERT_MONTHS);
        return products.findExpiring(bid, cutoff, PageRequest.of(0, MAX_LIST)).stream()
                .map(p -> ProductResponse.from(p, pct, today)).toList();
    }

    /** Lists deleted products currently held in the 30-day Trash bin for this business. */
    public List<ProductResponse> listTrash() {
        Long bid = currentUser.businessId();
        BigDecimal pct = settings.defaultLowStockPct(bid);
        LocalDate today = today(bid);
        Instant cutoff = Instant.now().minus(Product.TRASH_RETENTION_DAYS, ChronoUnit.DAYS);
        return products.findTrash(bid, cutoff).stream()
                .map(p -> ProductResponse.from(p, pct, today)).toList();
    }

    @Transactional
    public ProductResponse create(ProductRequest request) {
        Long bid = currentUser.businessId();
        String resolvedSku = resolveSku(bid, request.sku(), request.name());
        requireDealer(bid, request.preferredDealerId());

        int opening = request.openingQuantity() == null ? 0 : request.openingQuantity();
        Product product = new Product();
        product.setBusinessId(bid);
        apply(product, request, resolvedSku);
        product.setReferenceLevel(request.referenceLevel() != null ? request.referenceLevel() : opening);
        products.save(product);

        if (opening > 0) {
            inventory.record(product, MovementType.OPENING, opening, "PRODUCT", product.getId(),
                    "Opening stock", currentUser.userId());
        }
        LocalDate today = today(bid);
        alerts.evaluateExpiry(product, today);
        return ProductResponse.from(product, settings.defaultLowStockPct(bid), today);
    }

    @Transactional
    public ProductResponse update(Long id, ProductRequest request) {
        Long bid = currentUser.businessId();
        Product product = findActiveOrTrashed(id, bid);
        String resolvedSku = (request.sku() == null || request.sku().isBlank())
                ? product.getSku()
                : request.sku().trim();
        if (!product.getSku().equalsIgnoreCase(resolvedSku)) {
            requireUniqueSku(bid, resolvedSku);
        }
        requireDealer(bid, request.preferredDealerId());
        if (!Objects.equals(product.getExpiryDate(), request.expiryDate())) {
            product.setExpiryAlerted(false);   // new expiry date should be re-evaluated freshly
        }
        apply(product, request, resolvedSku);
        if (request.referenceLevel() != null) {
            product.setReferenceLevel(request.referenceLevel());
        }
        LocalDate today = today(bid);
        alerts.evaluate(product, product.getQuantityOnHand());
        alerts.evaluateExpiry(product, today);
        return ProductResponse.from(product, settings.defaultLowStockPct(bid), today);
    }

    /** Moves a product to the 30-day Trash bin (recoverable via restore until purged). */
    @Transactional
    public void archive(Long id) {
        Product product = findActiveOrTrashed(id, currentUser.businessId());
        if (product.isActive() || product.getDeletedAt() == null) {
            product.setActive(false);
            product.setDeletedAt(Instant.now());
        }
    }

    /** Restores a trashed product back to the active catalog if still within its 30-day window. */
    @Transactional
    public ProductResponse restore(Long id) {
        Long bid = currentUser.businessId();
        Product product = findActiveOrTrashed(id, bid);
        Instant cutoff = Instant.now().minus(Product.TRASH_RETENTION_DAYS, ChronoUnit.DAYS);
        if (!product.isActive() && product.getDeletedAt() != null && product.getDeletedAt().isBefore(cutoff)) {
            throw new BusinessRuleException("This item has exceeded the 30-day trash window and can no longer be restored");
        }
        product.setActive(true);
        product.setDeletedAt(null);
        LocalDate today = today(bid);
        alerts.evaluate(product, product.getQuantityOnHand());
        alerts.evaluateExpiry(product, today);
        return ProductResponse.from(product, settings.defaultLowStockPct(bid), today);
    }

    /** Permanently deletes one item from Trash and frees its SKU while keeping ledger FK integrity. */
    @Transactional
    public void deleteFromTrash(Long id) {
        Long bid = currentUser.businessId();
        Product product = findActiveOrTrashed(id, bid);
        if (product.isActive()) {
            throw new BusinessRuleException("Move the product to Trash before deleting it permanently");
        }
        purgeProduct(product);
    }

    /** Permanently clears every item currently in Trash for this business. */
    @Transactional
    public int clearTrash() {
        Long bid = currentUser.businessId();
        Instant cutoff = Instant.now().minus(Product.TRASH_RETENTION_DAYS, ChronoUnit.DAYS);
        List<Product> trashed = products.findTrash(bid, cutoff);
        trashed.forEach(this::purgeProduct);
        return trashed.size();
    }

    /** Runs daily at 03:15 UTC to auto-purge Trash items older than 30 days. */
    @Scheduled(cron = "0 15 3 * * *", zone = "UTC")
    @Transactional
    public void purgeExpiredTrash() {
        Instant cutoff = Instant.now().minus(Product.TRASH_RETENTION_DAYS, ChronoUnit.DAYS);
        List<Product> expired = products.findExpiredTrash(cutoff);
        expired.forEach(this::purgeProduct);
    }

    private void purgeProduct(Product p) {
        p.setActive(false);
        p.setPurged(true);
        p.setDeletedAt(null);
        // Release the original SKU so the user can reuse it freely while preserving past sales/ledger rows
        String suffix = "~DEL-" + p.getId();
        int maxBase = Math.max(1, 64 - suffix.length());
        String base = p.getSku().length() > maxBase ? p.getSku().substring(0, maxBase) : p.getSku();
        p.setSku(base + suffix);
    }

    private String resolveSku(Long bid, String requestedSku, String name) {
        if (requestedSku != null && !requestedSku.isBlank()) {
            String trimmed = requestedSku.trim();
            requireUniqueSku(bid, trimmed);
            return trimmed;
        }
        String prefix = Arrays.stream((name == null ? "ITEM" : name)
                        .toUpperCase(Locale.ROOT)
                        .replaceAll("[^A-Z0-9\\s]", " ")
                        .trim()
                        .split("\\s+"))
                .filter(w -> !w.isBlank())
                .limit(2)
                .map(w -> w.substring(0, Math.min(3, w.length())))
                .collect(Collectors.joining("-"));
        if (prefix.isBlank()) {
            prefix = "SKU";
        }
        for (int attempt = 0; attempt < 20; attempt++) {
            String candidate = prefix + "-" + (100 + RANDOM.nextInt(900));
            if (!products.existsByBusinessIdAndSkuIgnoreCase(bid, candidate)) {
                return candidate;
            }
        }
        return prefix + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase(Locale.ROOT);
    }

    private void apply(Product p, ProductRequest r, String resolvedSku) {
        p.setSku(resolvedSku);
        p.setName(r.name().trim());
        p.setUnit(r.unit() == null || r.unit().isBlank() ? "piece" : r.unit().trim());
        p.setCategory(r.category() == null || r.category().isBlank() ? null : r.category().trim());
        p.setCostPrice(r.costPrice());
        p.setSellingPrice(r.sellingPrice());
        p.setReorderPct(r.reorderPct());
        p.setPreferredDealerId(r.preferredDealerId());
        p.setExpiryDate(r.expiryDate());
    }

    private LocalDate today(Long businessId) {
        LocalDate d = settings != null ? settings.today(businessId) : null;
        return d != null ? d : LocalDate.now(ZoneOffset.UTC);
    }

    private Product findActiveOrTrashed(Long id, Long bid) {
        return products.findByIdAndBusinessId(id, bid)
                .filter(p -> !p.isPurged())
                .orElseThrow(() -> new NotFoundException("Product", id));
    }

    private void requireUniqueSku(Long bid, String sku) {
        if (products.existsByBusinessIdAndSkuIgnoreCase(bid, sku.trim())) {
            throw new ConflictException("A product with SKU " + sku.trim() + " already exists (it may be in Trash)");
        }
    }

    private void requireDealer(Long bid, Long dealerId) {
        if (dealerId != null && dealers.findByIdAndBusinessId(dealerId, bid).isEmpty()) {
            throw new NotFoundException("Dealer", dealerId);
        }
    }
}
