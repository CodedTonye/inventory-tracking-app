package com.inventory.inventorytrackingapp.service;

import static com.inventory.inventorytrackingapp.TestData.dealer;
import static com.inventory.inventorytrackingapp.TestData.product;
import static com.inventory.inventorytrackingapp.TestData.withId;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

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
import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import java.time.LocalDate;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class TaskServiceTest {

    @Mock TaskRepository tasks;
    @Mock ProductRepository products;
    @Mock DealerRepository dealers;
    @Mock UserRepository users;
    @Mock SettingsService settings;
    @Mock CurrentUser currentUser;
    @InjectMocks TaskService service;

    @BeforeEach
    void setUp() {
        when(currentUser.businessId()).thenReturn(1L);
        when(settings.today(1L)).thenReturn(LocalDate.now());
        when(tasks.save(any(Task.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }

    private static TaskRequest general(String title, LocalDate due) {
        return new TaskRequest(TaskType.GENERAL, title, null, null, due, null, null, null, null);
    }

    private Task taskWithStatus(TaskStatus status) {
        Task task = withId(new Task(), 5L);
        task.setBusinessId(1L);
        task.setTitle("t");
        task.setStatus(status);
        when(tasks.findByIdAndBusinessId(5L, 1L)).thenReturn(Optional.of(task));
        return task;
    }

    @Test
    void aGeneralTaskGetsSensibleDefaults() {
        TaskResponse response = service.create(general("  Call the bank ", null));

        assertThat(response.title()).isEqualTo("Call the bank");
        assertThat(response.status()).isEqualTo(TaskStatus.TO_DO);
        assertThat(response.priority()).isEqualTo(Priority.MEDIUM);
        assertThat(response.overdue()).isFalse();
    }

    @Test
    void anOrderTaskNeedsAProductAndAQuantity() {
        assertThatThrownBy(() -> service.create(new TaskRequest(TaskType.ORDER, "Order rice", null, null, null,
                null, null, null, null))).isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> service.create(new TaskRequest(TaskType.ORDER, "Order rice", null, null, null,
                null, 10L, null, null))).isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> service.create(new TaskRequest(TaskType.ORDER, "Order rice", null, null, null,
                null, null, 5, null))).isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void referencesToThingsOutsideThisBusinessAreNotFound() {
        assertThatThrownBy(() -> service.create(new TaskRequest(TaskType.ORDER, "Order", null, null, null,
                null, 10L, 5, null))).isInstanceOf(NotFoundException.class);
        assertThatThrownBy(() -> service.create(new TaskRequest(TaskType.FOLLOW_UP, "Call", null, null, null,
                3L, null, null, null))).isInstanceOf(NotFoundException.class);
        assertThatThrownBy(() -> service.create(new TaskRequest(TaskType.GENERAL, "Do", null, null, null,
                null, null, null, 9L))).isInstanceOf(NotFoundException.class);
    }

    @Test
    void anOpenTaskPastItsDueDateIsOverdue() {
        assertThat(service.create(general("a", LocalDate.now().minusDays(1))).overdue()).isTrue();
        assertThat(service.create(general("b", LocalDate.now())).overdue()).isFalse();
        assertThat(service.create(general("c", LocalDate.now().plusDays(3))).overdue()).isFalse();
    }

    @Test
    void anOpenTaskCanMoveForward() {
        taskWithStatus(TaskStatus.TO_DO);
        assertThat(service.changeStatus(5L, TaskStatus.ORDERED).status()).isEqualTo(TaskStatus.ORDERED);
        assertThat(service.changeStatus(5L, TaskStatus.DONE).status()).isEqualTo(TaskStatus.DONE);
    }

    @Test
    void aFinishedTaskCannotBeChangedAgain() {
        taskWithStatus(TaskStatus.DONE);
        assertThatThrownBy(() -> service.changeStatus(5L, TaskStatus.TO_DO)).isInstanceOf(BusinessRuleException.class);

        taskWithStatus(TaskStatus.CANCELLED);
        assertThatThrownBy(() -> service.changeStatus(5L, TaskStatus.DONE)).isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void aTaskOfAnotherBusinessIsNotFound() {
        assertThatThrownBy(() -> service.changeStatus(99L, TaskStatus.DONE)).isInstanceOf(NotFoundException.class);
    }

    private Product lowRice(int quantity) {
        Product rice = product(10L, "Rice 5kg", "RICE-5", quantity, 20);
        rice.setPreferredDealerId(3L);
        when(products.findByIdAndBusinessId(10L, 1L)).thenReturn(Optional.of(rice));
        when(dealers.findByIdAndBusinessId(3L, 1L)).thenReturn(Optional.of(dealer(3L, "Fresh Foods")));
        return rice;
    }

    @Test
    void theOrderTaskTargetsThePreferredDealerAndTheMissingQuantity() {
        lowRice(5);

        TaskResponse response = service.createOrderTask(10L);

        assertThat(response.type()).isEqualTo(TaskType.ORDER);
        assertThat(response.title()).isEqualTo("Order Rice 5kg from Fresh Foods");
        assertThat(response.quantity()).isEqualTo(15);   // 20 (full) - 5 (left)
        assertThat(response.productId()).isEqualTo(10L);
        assertThat(response.dealerId()).isEqualTo(3L);
        assertThat(response.priority()).isEqualTo(Priority.MEDIUM);
    }

    @Test
    void anOutOfStockProductGivesAHighPriorityTask() {
        lowRice(0);
        assertThat(service.createOrderTask(10L).priority()).isEqualTo(Priority.HIGH);
    }

    @Test
    void theQuantityIsAtLeastOneEvenWhenStockIsAboveTheReferenceLevel() {
        lowRice(25);
        assertThat(service.createOrderTask(10L).quantity()).isEqualTo(1);
    }

    @Test
    void withoutAPreferredDealerTheTaskIsStillCreated() {
        Product rice = lowRice(5);
        rice.setPreferredDealerId(null);

        TaskResponse response = service.createOrderTask(10L);
        assertThat(response.dealerId()).isNull();
        assertThat(response.title()).isEqualTo("Order Rice 5kg");
    }

    @Test
    void anUnknownProductIsNotFound() {
        assertThatThrownBy(() -> service.createOrderTask(999L)).isInstanceOf(NotFoundException.class);
    }

    @Test
    void longProductAndDealerNamesAreTruncatedTo255Characters() {
        Product p = product(10L, "P".repeat(200), "LONG-1", 1, 10);
        p.setPreferredDealerId(3L);
        when(products.findByIdAndBusinessId(10L, 1L)).thenReturn(Optional.of(p));
        when(dealers.findByIdAndBusinessId(3L, 1L)).thenReturn(Optional.of(dealer(3L, "D".repeat(200))));

        TaskResponse response = service.createOrderTask(10L);
        assertThat(response.title()).hasSize(255);
    }
}
