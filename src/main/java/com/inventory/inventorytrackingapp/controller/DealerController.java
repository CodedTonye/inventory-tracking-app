package com.inventory.inventorytrackingapp.controller;

import com.inventory.inventorytrackingapp.dto.request.DealerRequest;
import com.inventory.inventorytrackingapp.dto.response.DealerResponse;
import com.inventory.inventorytrackingapp.security.Perm;
import com.inventory.inventorytrackingapp.service.DealerService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
@RestController
@RequestMapping("/api/dealers")
public class DealerController {

    private final DealerService service;

    public DealerController(DealerService service) {
        this.service = service;
    }

    @GetMapping
    public List<DealerResponse> list() {
        return service.list();
    }

    @GetMapping("/{id}")
    public DealerResponse get(@PathVariable Long id) {
        return service.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(Perm.MANAGER_UP)
    public DealerResponse create(@Valid @RequestBody DealerRequest request) {
        return service.create(request);
    }

    @PutMapping("/{id}")
    @PreAuthorize(Perm.MANAGER_UP)
    public DealerResponse update(@PathVariable Long id, @Valid @RequestBody DealerRequest request) {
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
    public DealerResponse restore(@PathVariable Long id) {
        return service.restore(id);
    }
}
