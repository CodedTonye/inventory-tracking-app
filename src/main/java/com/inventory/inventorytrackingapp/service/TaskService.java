package com.inventory.inventorytrackingapp.service;

import com.inventory.inventorytrackingapp.util.Pages;
import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import org.springframework.data.domain.Sort;
import java.util.Set;
import com.inventory.inventorytrackingapp.data.entity.Dealer;
import com.inventory.inventorytrackingapp.data.entity.Product;
import com.inventory.inventorytrackingapp.data.entity.Task;
import com.inventory.inventorytrackingapp.data.enums.Priority;
import com.inventory.inventorytrackingapp.data.enums.TaskStatus;
import com.inventory.inventorytrackingapp.data.enums.TaskType;
import com.inventory.inventorytrackingapp.data.repository.DealerRepository;
import com.inventory.inventorytrackingapp.data.repository.ProductRepository;
import com.inventory.inventorytrackingapp.data.repository.TaskRepository;
import com.inventory.inventorytrackingapp.data.repository.UserRepository;
import com.inventory.inventorytrackingapp.dto.request.TaskRequest;
import com.inventory.inventorytrackingapp.dto.response.TaskResponse;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
@Service
@Transactional(readOnly = true)
public class TaskService {

    private static final int MAX_TITLE_LENGTH = 255;

    private final TaskRepository tasks;
    private final ProductRepository products;
    private final DealerRepository dealers;
    private final UserRepository users;
    private final SettingsService settings;
    private final CurrentUser currentUser;

    @org.springframework.beans.factory.annotation.Autowired
    public TaskService(TaskRepository tasks, ProductRepository products, DealerRepository dealers,
                       UserRepository users, SettingsService settings, CurrentUser currentUser) {
        this.tasks = tasks;
        this.products = products;
        this.dealers = dealers;
        this.users = users;
        this.settings = settings;
        this.currentUser = currentUser;
    }

    /** status = null lists everything; status = OPEN-like filtering is done by passing a status. */
    public Page<TaskResponse> list(TaskStatus status, Pageable requested) {
        Long bid = currentUser.businessId();
        Pageable pageable = Pages.restrict(requested, Set.of("id", "dueDate", "priority", "status", "title"), Sort.by("dueDate"));
        LocalDate today = today(bid);
        Page<Task> page = status == null
                ? tasks.findByBusinessId(bid, pageable)
                : tasks.findByBusinessIdAndStatusIn(bid, List.of(status), pageable);
        return page.map(t -> TaskResponse.from(t, today));
    }

    @Transactional
    public TaskResponse create(TaskRequest request) {
        Long bid = currentUser.businessId();
        Task task = new Task();
        task.setBusinessId(bid);
        apply(task, request);
        return TaskResponse.from(tasks.save(task), today(bid));
    }

    @Transactional
    public TaskResponse update(Long id, TaskRequest request) {
        Task task = find(id);
        apply(task, request);
        return TaskResponse.from(task, today(currentUser.businessId()));
    }

    @Transactional
    public TaskResponse changeStatus(Long id, TaskStatus status) {
        Task task = find(id);
        if (task.getStatus() == TaskStatus.DONE || task.getStatus() == TaskStatus.CANCELLED) {
            throw new BusinessRuleException("A " + task.getStatus() + " task cannot be changed");
        }
        task.setStatus(status);
        return TaskResponse.from(task, today(currentUser.businessId()));
    }

    /**
     * The "low stock to order" shortcut: builds an ORDER task for a product, addressed to its
     * preferred dealer, for the quantity needed to get back to its reference level.
     */
    @Transactional
    public TaskResponse createOrderTask(Long productId) {
        Long bid = currentUser.businessId();
        Product product = products.findByIdAndBusinessId(productId, bid)
                .orElseThrow(() -> new NotFoundException("Product", productId));
        Dealer dealer = product.getPreferredDealerId() == null ? null
                : dealers.findByIdAndBusinessId(product.getPreferredDealerId(), bid).orElse(null);

        Task task = new Task();
        task.setBusinessId(bid);
        task.setType(TaskType.ORDER);
        String rawTitle = "Order " + product.getName() + (dealer != null ? " from " + dealer.getName() : "");
        task.setTitle(truncate(rawTitle, MAX_TITLE_LENGTH));
        task.setProductId(product.getId());
        task.setDealerId(dealer != null ? dealer.getId() : null);
        task.setQuantity(Math.max(product.getReferenceLevel() - product.getQuantityOnHand(), 1));
        task.setPriority(product.getQuantityOnHand() == 0 ? Priority.HIGH : Priority.MEDIUM);
        return TaskResponse.from(tasks.save(task), today(bid));
    }

    private LocalDate today(Long businessId) {
        LocalDate d = settings != null ? settings.today(businessId) : null;
        return d != null ? d : LocalDate.now();
    }

    private static String truncate(String s, int max) {
        return s.length() <= max ? s : s.substring(0, max);
    }

    private void apply(Task task, TaskRequest r) {
        Long bid = currentUser.businessId();
        if (r.type() == TaskType.ORDER
                && (r.quantity() == null || (r.productId() == null && (r.description() == null || r.description().isBlank())))) {
            throw new BusinessRuleException("An ORDER task needs a product and a quantity");
        }
        if (r.dealerId() != null && dealers.findByIdAndBusinessId(r.dealerId(), bid).isEmpty()) {
            throw new NotFoundException("Dealer", r.dealerId());
        }
        if (r.productId() != null && products.findByIdAndBusinessId(r.productId(), bid).isEmpty()) {
            throw new NotFoundException("Product", r.productId());
        }
        if (r.assigneeId() != null && users.findByIdAndBusinessId(r.assigneeId(), bid).isEmpty()) {
            throw new NotFoundException("User", r.assigneeId());
        }
        task.setType(r.type());
        task.setTitle(r.title().trim());
        task.setDescription(r.description() == null || r.description().isBlank() ? null : r.description().trim());
        task.setPriority(r.priority() != null ? r.priority() : Priority.MEDIUM);
        task.setDueDate(r.dueDate());
        task.setDealerId(r.dealerId());
        task.setProductId(r.productId());
        task.setQuantity(r.quantity());
        task.setAssigneeId(r.assigneeId());
    }

    private Task find(Long id) {
        return tasks.findByIdAndBusinessId(id, currentUser.businessId())
                .orElseThrow(() -> new NotFoundException("Task", id));
    }
}
