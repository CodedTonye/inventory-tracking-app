package com.inventory.inventorytrackingapp.service;

import com.inventory.inventorytrackingapp.data.entity.AppUser;
import com.inventory.inventorytrackingapp.data.enums.Role;
import com.inventory.inventorytrackingapp.data.repository.UserRepository;
import com.inventory.inventorytrackingapp.dto.request.PasswordChangeRequest;
import com.inventory.inventorytrackingapp.dto.request.UserRequest;
import com.inventory.inventorytrackingapp.dto.request.UserUpdateRequest;
import com.inventory.inventorytrackingapp.dto.response.UserResponse;
import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import com.inventory.inventorytrackingapp.exception.ConflictException;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import com.inventory.inventorytrackingapp.util.Names;
import java.util.List;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
@Service
@Transactional(readOnly = true)
public class UserService {

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final CurrentUser currentUser;

    public UserService(UserRepository users, PasswordEncoder passwordEncoder, CurrentUser currentUser) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.currentUser = currentUser;
    }

    public List<UserResponse> list() {
        return users.findByBusinessIdOrderByName(currentUser.businessId()).stream()
                .map(UserResponse::from).toList();
    }

    /** The logged-in user, so the front end can restore the session after a page refresh. */
    public UserResponse me() {
        return users.findById(currentUser.userId()).map(UserResponse::from)
                .orElseThrow(() -> new NotFoundException("User", currentUser.userId()));
    }

    @Transactional
    public UserResponse create(UserRequest request) {
        if (request.role() == Role.OWNER) {
            throw new BusinessRuleException("A business has one owner; choose MANAGER or STAFF");
        }
        String name = Names.requireValid(request.name(), "User name");
        String email = Names.requireValidEmail(request.email());
        if (Names.containsWhitespace(request.password())) {
            throw new BusinessRuleException("Password must not contain spaces");
        }
        if (!Names.fitsBcrypt(request.password())) {
            throw new BusinessRuleException("Password must be at most 72 bytes (UTF-8)");
        }
        if (request.password().equalsIgnoreCase(email)) {
            throw new BusinessRuleException("Password must not be the same as the user's email address");
        }
        if (users.existsByEmailIgnoreCase(email)) {
            throw new ConflictException("An account with this email already exists");
        }
        AppUser user = new AppUser();
        user.setBusinessId(currentUser.businessId());
        user.setName(name);
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setRole(request.role());
        return UserResponse.from(users.save(user));
    }

    @Transactional
    public UserResponse update(Long id, UserUpdateRequest request) {
        AppUser user = users.findByIdAndBusinessId(id, currentUser.businessId())
                .orElseThrow(() -> new NotFoundException("User", id));
        if (user.getRole() == Role.OWNER) {
            throw new BusinessRuleException("The owner account cannot be changed here");
        }
        if (request.role() == Role.OWNER) {
            throw new BusinessRuleException("A business has one owner; choose MANAGER or STAFF");
        }
        user.setName(Names.requireValid(request.name(), "User name"));
        user.setRole(request.role());
        user.setActive(request.active());
        return UserResponse.from(user);
    }

    @Transactional
    public void changeOwnPassword(PasswordChangeRequest request) {
        AppUser user = users.findById(currentUser.userId())
                .orElseThrow(() -> new NotFoundException("User", currentUser.userId()));
        if (!Names.fitsBcrypt(request.currentPassword())
                || !passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BusinessRuleException("Current password is wrong");
        }
        if (Names.containsWhitespace(request.newPassword())) {
            throw new BusinessRuleException("New password must not contain spaces");
        }
        if (!Names.fitsBcrypt(request.newPassword())) {
            throw new BusinessRuleException("New password must be at most 72 bytes (UTF-8)");
        }
        if (request.newPassword().equals(request.currentPassword())) {
            throw new BusinessRuleException("New password must be different from your current password");
        }
        if (request.newPassword().equalsIgnoreCase(user.getEmail())) {
            throw new BusinessRuleException("New password must not be the same as your email address");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
    }
}
