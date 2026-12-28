package com.inventory.inventorytrackingapp.controller;

import com.inventory.inventorytrackingapp.dto.request.ProductRequest;
import com.inventory.inventorytrackingapp.dto.response.ProductResponse;
import com.inventory.inventorytrackingapp.security.Perm;
import com.inventory.inventorytrackingapp.service.ProductService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
@RestController
@RequestMapping("/api/products")
public class ProductController {

    private final ProductService service;

    public ProductController(ProductService service) {
        this.service = service;
    }

    @GetMapping
    public Page<ProductResponse> list(@RequestParam(required = false) String q,
                                      @PageableDefault(size = 20, sort = "name") Pageable pageable) {
        return service.list(q, pageable);
    }

    @GetMapping("/low-stock")
    public List<ProductResponse> lowStock() {
        return service.lowStock();
    }

    @GetMapping("/expiring")
    public List<ProductResponse> expiring() {
        return service.expiring();
    }

    @GetMapping("/trash")
    @PreAuthorize(Perm.MANAGER_UP)
    public List<ProductResponse> trash() {
        return service.listTrash();
    }

    @GetMapping("/{id}")
    public ProductResponse get(@PathVariable Long id) {
        return service.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(Perm.MANAGER_UP)
    public ProductResponse create(@Valid @RequestBody ProductRequest request) {
        return service.create(request);
    }

    @PutMapping("/{id}")
    @PreAuthorize(Perm.MANAGER_UP)
    public ProductResponse update(@PathVariable Long id, @Valid @RequestBody ProductRequest request) {
        return service.update(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize(Perm.MANAGER_UP)
    public void archive(@PathVariable Long id) {
        service.archive(id);
    }

    @PostMapping("/{id}/restore")
    @PreAuthorize(Perm.MANAGER_UP)
    public ProductResponse restore(@PathVariable Long id) {
        return service.restore(id);
    }

    @DeleteMapping("/trash/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize(Perm.MANAGER_UP)
    public void deleteFromTrash(@PathVariable Long id) {
        service.deleteFromTrash(id);
    }

    @DeleteMapping("/trash")
    @PreAuthorize(Perm.MANAGER_UP)
    public Map<String, Integer> clearTrash() {
        return Map.of("deleted", service.clearTrash());
    }
}
