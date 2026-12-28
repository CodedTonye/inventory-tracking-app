package com.inventory.inventorytrackingapp.service;

import org.springframework.security.access.AccessDeniedException;
import com.inventory.inventorytrackingapp.security.LoginAttemptLimiter;
import com.inventory.inventorytrackingapp.exception.TooManyRequestsException;
import static com.inventory.inventorytrackingapp.TestData.user;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.inventory.inventorytrackingapp.data.entity.AppUser;
import com.inventory.inventorytrackingapp.data.entity.Business;
import com.inventory.inventorytrackingapp.data.enums.Role;
import com.inventory.inventorytrackingapp.data.repository.BusinessRepository;
import com.inventory.inventorytrackingapp.data.repository.UserRepository;
import com.inventory.inventorytrackingapp.dto.request.LoginRequest;
import com.inventory.inventorytrackingapp.dto.request.PasswordChangeRequest;
import com.inventory.inventorytrackingapp.dto.request.RegisterRequest;
import com.inventory.inventorytrackingapp.dto.request.UserRequest;
import com.inventory.inventorytrackingapp.dto.request.UserUpdateRequest;
import com.inventory.inventorytrackingapp.dto.response.AuthResponse;
import com.inventory.inventorytrackingapp.dto.response.UserResponse;
import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import com.inventory.inventorytrackingapp.exception.ConflictException;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import com.inventory.inventorytrackingapp.security.JwtService;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class AuthAndUserServiceTest {

    @Mock BusinessRepository businesses;
    @Mock UserRepository users;
    @Mock PasswordEncoder encoder;
    @Mock JwtService jwtService;
    @Mock CurrentUser currentUser;

    private final LoginAttemptLimiter limiter = new LoginAttemptLimiter(5, 15);
    private AuthService auth;
    private UserService userService;

    @BeforeEach
    void setUp() {
        auth = new AuthService(businesses, users, encoder, jwtService, limiter, true);
        userService = new UserService(users, encoder, currentUser);
        when(encoder.encode(anyString())).thenReturn("hash");
        when(jwtService.issue(any())).thenReturn("token");
        when(jwtService.ttlSeconds()).thenReturn(3600L);
        when(users.save(any(AppUser.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(currentUser.businessId()).thenReturn(1L);
        when(currentUser.userId()).thenReturn(5L);
    }

    private static RegisterRequest register(String currency, String timezone, String email) {
        return new RegisterRequest("DemoStore", currency, timezone, "DemoOwner", email, "ChangeMe123");
    }

    @Test
    void registeringCreatesABusinessAndItsOwner() {
        AuthResponse response = auth.register(register("ngn", null, "Owner@Demo.Test"));

        ArgumentCaptor<Business> business = ArgumentCaptor.forClass(Business.class);
        verify(businesses).save(business.capture());
        assertThat(business.getValue().getName()).isEqualTo("DemoStore");
        assertThat(business.getValue().getCurrency()).isEqualTo("NGN");
        assertThat(business.getValue().getTimezone()).isEqualTo("UTC");

        ArgumentCaptor<AppUser> owner = ArgumentCaptor.forClass(AppUser.class);
        verify(users).save(owner.capture());
        assertThat(owner.getValue().getEmail()).isEqualTo("owner@demo.test");
        assertThat(owner.getValue().getRole()).isEqualTo(Role.OWNER);
        assertThat(owner.getValue().getPasswordHash()).isEqualTo("hash");
        assertThat(owner.getValue().getName()).isEqualTo("DemoOwner");

        assertThat(response.accessToken()).isEqualTo("token");
        assertThat(response.tokenType()).isEqualTo("Bearer");
        assertThat(response.user().role()).isEqualTo(Role.OWNER);
    }

    @Test
    void aTimeZoneCanBeChosenAtRegistration() {
        auth.register(register("NGN", "Africa/Lagos", "o@demo.test"));
        ArgumentCaptor<Business> business = ArgumentCaptor.forClass(Business.class);
        verify(businesses).save(business.capture());
        assertThat(business.getValue().getTimezone()).isEqualTo("Africa/Lagos");
    }

    @Test
    void aBlankTimeZoneMeansUtc() {
        auth.register(register("NGN", "   ", "o@demo.test"));
        ArgumentCaptor<Business> business = ArgumentCaptor.forClass(Business.class);
        verify(businesses).save(business.capture());
        assertThat(business.getValue().getTimezone()).isEqualTo("UTC");
    }

    @Test
    void anEmailThatIsAlreadyRegisteredIsAConflictAndCreatesNothing() {
        when(users.existsByEmailIgnoreCase("owner@demo.test")).thenReturn(true);

        assertThatThrownBy(() -> auth.register(register("NGN", null, "OWNER@demo.test")))
                .isInstanceOf(ConflictException.class);
        verify(businesses, never()).save(any());
        verify(users, never()).save(any());
    }

    @Test
    void aNonNgnCurrencyOrUnknownTimeZoneCreatesNothing() {
        assertThatThrownBy(() -> auth.register(register("USD", null, "o@demo.test")))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("NGN");
        assertThatThrownBy(() -> auth.register(register("ZZZ", null, "o@demo.test")))
                .isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> auth.register(register("NGN", "Mars/Olympus", "o@demo.test")))
                .isInstanceOf(BusinessRuleException.class);
        verify(businesses, never()).save(any());
    }

    @Test
    void aValidLoginReturnsAToken() {
        AppUser owner = user(1L, Role.OWNER, true);
        when(users.findByEmailIgnoreCase("owner@test.local")).thenReturn(Optional.of(owner));
        when(encoder.matches("good", "hash")).thenReturn(true);

        AuthResponse response = auth.login(new LoginRequest("OWNER@test.local", "good"));
        assertThat(response.accessToken()).isEqualTo("token");
        assertThat(response.expiresInSeconds()).isEqualTo(3600);
    }

    @Test
    void spacesInLoginEmailOrPasswordAreRefused() {
        assertThatThrownBy(() -> auth.login(new LoginRequest(" owner@test.local ", "good")))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("spaces");
        assertThatThrownBy(() -> auth.login(new LoginRequest("owner@test.local", "good pass")))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("spaces");
    }

    @Test
    void anUnknownEmailAndAWrongPasswordLookTheSame() {
        AppUser owner = user(1L, Role.OWNER, true);
        when(users.findByEmailIgnoreCase("owner@test.local")).thenReturn(Optional.of(owner));
        when(encoder.matches("bad", "hash")).thenReturn(false);

        assertThatThrownBy(() -> auth.login(new LoginRequest("nobody@test.local", "bad")))
                .isInstanceOf(BadCredentialsException.class);
        assertThatThrownBy(() -> auth.login(new LoginRequest("owner@test.local", "bad")))
                .isInstanceOf(BadCredentialsException.class);
    }

    @Test
    void aDeactivatedUserCannotLogIn() {
        AppUser staff = user(2L, Role.STAFF, false);
        when(users.findByEmailIgnoreCase("staff@test.local")).thenReturn(Optional.of(staff));
        when(encoder.matches("good", "hash")).thenReturn(true);

        assertThatThrownBy(() -> auth.login(new LoginRequest("staff@test.local", "good")))
                .isInstanceOf(BadCredentialsException.class);
    }

    @Test
    void theOwnerCanCreateAStaffMember() {
        UserResponse created = userService.create(new UserRequest("Sam", "Sam@Shop.Test", "password1", Role.STAFF));

        assertThat(created.email()).isEqualTo("sam@shop.test");
        assertThat(created.role()).isEqualTo(Role.STAFF);
        assertThat(created.name()).isEqualTo("Sam");
        ArgumentCaptor<AppUser> saved = ArgumentCaptor.forClass(AppUser.class);
        verify(users).save(saved.capture());
        assertThat(saved.getValue().getBusinessId()).isEqualTo(1L);
        assertThat(saved.getValue().getPasswordHash()).isEqualTo("hash");
    }

    @Test
    void aSecondOwnerCannotBeCreated() {
        assertThatThrownBy(() -> userService.create(new UserRequest("X", "x@shop.test", "password1", Role.OWNER)))
                .isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void aDuplicateEmailIsAConflict() {
        when(users.existsByEmailIgnoreCase("sam@shop.test")).thenReturn(true);
        assertThatThrownBy(() -> userService.create(new UserRequest("Sam", "Sam@shop.test", "password1", Role.STAFF)))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void aStaffMemberCanBeChangedAndDeactivated() {
        AppUser staff = user(9L, Role.STAFF, true);
        when(users.findByIdAndBusinessId(9L, 1L)).thenReturn(Optional.of(staff));

        UserResponse updated = userService.update(9L, new UserUpdateRequest("SamB", Role.MANAGER, false));
        assertThat(updated.role()).isEqualTo(Role.MANAGER);
        assertThat(updated.active()).isFalse();
        assertThat(updated.name()).isEqualTo("SamB");
    }

    @Test
    void theOwnerAccountCannotBeEditedOrAnyoneMadeOwner() {
        AppUser owner = user(1L, Role.OWNER, true);
        AppUser staff = user(9L, Role.STAFF, true);
        when(users.findByIdAndBusinessId(1L, 1L)).thenReturn(Optional.of(owner));
        when(users.findByIdAndBusinessId(9L, 1L)).thenReturn(Optional.of(staff));

        assertThatThrownBy(() -> userService.update(1L, new UserUpdateRequest("x", Role.STAFF, false)))
                .isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> userService.update(9L, new UserUpdateRequest("x", Role.OWNER, true)))
                .isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void aUserOfAnotherBusinessIsNotFound() {
        assertThatThrownBy(() -> userService.update(77L, new UserUpdateRequest("x", Role.STAFF, true)))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    void listingReturnsTheBusinessUsers() {
        when(users.findByBusinessIdOrderByName(1L)).thenReturn(List.of(user(1L, Role.OWNER, true), user(2L, Role.STAFF, true)));
        assertThat(userService.list()).hasSize(2);
    }

    @Test
    void thePasswordChangesOnlyWhenTheCurrentOneIsRight() {
        AppUser me = user(5L, Role.STAFF, true);
        when(users.findById(5L)).thenReturn(Optional.of(me));
        when(encoder.matches("old-password", "hash")).thenReturn(true);
        when(encoder.matches("wrong", "hash")).thenReturn(false);
        when(encoder.encode("new-password")).thenReturn("new-hash");

        assertThatThrownBy(() -> userService.changeOwnPassword(new PasswordChangeRequest("wrong", "new-password")))
                .isInstanceOf(BusinessRuleException.class);
        assertThat(me.getPasswordHash()).isEqualTo("hash");

        userService.changeOwnPassword(new PasswordChangeRequest("old-password", "new-password"));
        assertThat(me.getPasswordHash()).isEqualTo("new-hash");
    }

    // ------------------------------------------------------------------ lockout, closed registration, /me

    private void stubOwnerLogin() {
        AppUser owner = user(1L, Role.OWNER, true);
        when(users.findByEmailIgnoreCase("owner@test.local")).thenReturn(Optional.of(owner));
        when(encoder.matches("good", "hash")).thenReturn(true);
        when(encoder.matches("bad", "hash")).thenReturn(false);
    }

    @Test
    void fiveWrongPasswordsLockTheAccountEvenForTheRightPassword() {
        stubOwnerLogin();
        for (int i = 0; i < 5; i++) {
            assertThatThrownBy(() -> auth.login(new LoginRequest("owner@test.local", "bad")))
                    .isInstanceOf(BadCredentialsException.class);
        }
        assertThatThrownBy(() -> auth.login(new LoginRequest("owner@test.local", "good")))
                .isInstanceOf(TooManyRequestsException.class);
        assertThatThrownBy(() -> auth.login(new LoginRequest("OWNER@test.local", "good")))
                .isInstanceOf(TooManyRequestsException.class);
    }

    @Test
    void unknownEmailsAreCountedToo() {
        for (int i = 0; i < 5; i++) {
            assertThatThrownBy(() -> auth.login(new LoginRequest("nobody@test.local", "bad")))
                    .isInstanceOf(BadCredentialsException.class);
        }
        assertThatThrownBy(() -> auth.login(new LoginRequest("nobody@test.local", "bad")))
                .isInstanceOf(TooManyRequestsException.class);
    }

    @Test
    void aSuccessfulLoginStartsTheCountAgain() {
        stubOwnerLogin();
        for (int i = 0; i < 4; i++) {
            assertThatThrownBy(() -> auth.login(new LoginRequest("owner@test.local", "bad")))
                    .isInstanceOf(BadCredentialsException.class);
        }
        assertThat(auth.login(new LoginRequest("owner@test.local", "good")).accessToken()).isEqualTo("token");
        for (int i = 0; i < 4; i++) {
            assertThatThrownBy(() -> auth.login(new LoginRequest("owner@test.local", "bad")))
                    .isInstanceOf(BadCredentialsException.class);
        }
        assertThat(auth.login(new LoginRequest("owner@test.local", "good")).accessToken()).isEqualTo("token");
    }

    @Test
    void whenRegistrationIsClosedNoBusinessIsCreated() {
        AuthService closed = new AuthService(businesses, users, encoder, jwtService, limiter, false);

        assertThatThrownBy(() -> closed.register(register("NGN", null, "o@demo.test")))
                .isInstanceOf(AccessDeniedException.class);
        verify(businesses, never()).save(any());
        verify(users, never()).save(any());
    }

    @Test
    void meReturnsTheLoggedInUser() {
        when(users.findById(5L)).thenReturn(Optional.of(user(5L, Role.STAFF, true)));
        UserResponse me = userService.me();
        assertThat(me.email()).isEqualTo("staff@test.local");
        assertThat(me.role()).isEqualTo(Role.STAFF);
    }

    @Test
    void meForADeletedUserIsNotFound() {
        assertThatThrownBy(() -> userService.me()).isInstanceOf(NotFoundException.class);
    }

    // ------------------------------------------------------------------ name, email & password edge cases

    @Test
    void businessAndOwnerNamesAllowSpacesOnlyAfterAtLeastThreeLetters() {
        // Multi-word names with >= 3 letters before the first space succeed
        AuthResponse ok = auth.register(new RegisterRequest("Emerald Market", "NGN", "UTC", "Amaka Okafor", "amaka@demo.test", "ChangeMe123"));
        assertThat(ok.user().name()).isEqualTo("Amaka Okafor");

        assertThatThrownBy(() -> auth.register(new RegisterRequest("AB", "NGN", "UTC", "Ada Obi", "o@demo.test", "ChangeMe123")))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("3 letters");
        assertThatThrownBy(() -> auth.register(new RegisterRequest("A b c", "NGN", "UTC", "Ada Obi", "o@demo.test", "ChangeMe123")))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("3 letters");
        assertThatThrownBy(() -> auth.register(new RegisterRequest("12345", "NGN", "UTC", "Ada Obi", "o@demo.test", "ChangeMe123")))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("3 letters");
        assertThatThrownBy(() -> auth.register(new RegisterRequest("DemoShop", "NGN", "UTC", "Al Obi", "o@demo.test", "ChangeMe123")))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("3 letters");
    }

    @Test
    void registeringClearsStalePreRegistrationLockout() {
        for (int i = 0; i < 5; i++) {
            assertThatThrownBy(() -> auth.login(new LoginRequest("fresh@demo.test", "bad")))
                    .isInstanceOf(BadCredentialsException.class);
        }
        assertThatThrownBy(() -> auth.login(new LoginRequest("fresh@demo.test", "ChangeMe123")))
                .isInstanceOf(TooManyRequestsException.class);

        auth.register(register("NGN", "UTC", "fresh@demo.test"));

        AppUser created = user(10L, Role.OWNER, true);
        when(users.findByEmailIgnoreCase("fresh@demo.test")).thenReturn(Optional.of(created));
        when(encoder.matches("ChangeMe123", "hash")).thenReturn(true);
        assertThat(auth.login(new LoginRequest("fresh@demo.test", "ChangeMe123")).accessToken()).isEqualTo("token");
    }

    @Test
    void passwordSameAsEmailOrExceedingBcryptLimitIsRefused() {
        assertThatThrownBy(() -> auth.register(new RegisterRequest("DemoShop", "NGN", "UTC", "DemoOwner", "owner@demo.test", "owner@demo.test")))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("email");
        assertThatThrownBy(() -> auth.register(new RegisterRequest("DemoShop", "NGN", "UTC", "DemoOwner", "owner@demo.test", "pass word1")))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("spaces");
        assertThatThrownBy(() -> auth.register(new RegisterRequest("DemoShop", "NGN", "UTC", "DemoOwner", "owner@demo.test", "\uD83D\uDE00".repeat(25))))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("72 bytes");
    }

    @Test
    void overLengthPasswordOnLoginReturnsBadCredentialsWithoutCrashing() {
        stubOwnerLogin();
        String hugePassword = "x".repeat(200);

        assertThatThrownBy(() -> auth.login(new LoginRequest("owner@test.local", hugePassword)))
                .isInstanceOf(BadCredentialsException.class);
    }

    @Test
    void userCreationAndUpdateEnforceThreeLetterNameAndPasswordRules() {
        assertThatThrownBy(() -> userService.create(new UserRequest("Jo", "jo@shop.test", "password123", Role.STAFF)))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("3 letters");
        assertThatThrownBy(() -> userService.create(new UserRequest("123", "jo@shop.test", "password123", Role.STAFF)))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("3 letters");

        AppUser staff = user(9L, Role.STAFF, true);
        when(users.findByIdAndBusinessId(9L, 1L)).thenReturn(Optional.of(staff));
        assertThatThrownBy(() -> userService.update(9L, new UserUpdateRequest("Al", Role.STAFF, true)))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("3 letters");
    }

    @Test
    void changingPasswordRefusesReusingTheSamePassword() {
        AppUser me = user(5L, Role.STAFF, true);
        when(users.findById(5L)).thenReturn(Optional.of(me));
        when(encoder.matches("same-pass", "hash")).thenReturn(true);

        assertThatThrownBy(() -> userService.changeOwnPassword(new PasswordChangeRequest("same-pass", "same-pass")))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("different");
    }
}
