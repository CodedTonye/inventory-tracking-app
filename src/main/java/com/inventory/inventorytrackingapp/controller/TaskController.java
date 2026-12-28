package com.inventory.inventorytrackingapp.controller;

import com.inventory.inventorytrackingapp.data.enums.TaskStatus;
import com.inventory.inventorytrackingapp.dto.request.TaskRequest;
import com.inventory.inventorytrackingapp.dto.request.TaskStatusRequest;
import com.inventory.inventorytrackingapp.dto.response.TaskResponse;
import com.inventory.inventorytrackingapp.security.Perm;
import com.inventory.inventorytrackingapp.service.TaskService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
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
@RequestMapping("/api/tasks")
public class TaskController {

    private final TaskService service;

    public TaskController(TaskService service) {
        this.service = service;
    }

    @GetMapping
    public Page<TaskResponse> list(@RequestParam(required = false) TaskStatus status,
                                   @PageableDefault(size = 20, sort = "dueDate") Pageable pageable) {
        return service.list(status, pageable);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(Perm.MANAGER_UP)
    public TaskResponse create(@Valid @RequestBody TaskRequest request) {
        return service.create(request);
    }

    @PutMapping("/{id}")
    @PreAuthorize(Perm.MANAGER_UP)
    public TaskResponse update(@PathVariable Long id, @Valid @RequestBody TaskRequest request) {
        return service.update(id, request);
    }

    @PostMapping("/{id}/status")
    public TaskResponse changeStatus(@PathVariable Long id, @Valid @RequestBody TaskStatusRequest request) {
        return service.changeStatus(id, request.status());
    }

    /** One click from a low-stock alert to an order task. */
    @PostMapping("/from-product/{productId}")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(Perm.MANAGER_UP)
    public TaskResponse fromProduct(@PathVariable Long productId) {
        return service.createOrderTask(productId);
    }
}
