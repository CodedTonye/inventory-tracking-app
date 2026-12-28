package com.inventory.inventorytrackingapp.exception;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ProblemDetail;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;

class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @Test
    void eachExceptionMapsToTheRightStatus() {
        assertThat(handler.notFound(new NotFoundException("Product", 5L)).getStatus()).isEqualTo(404);
        assertThat(handler.businessRule(new BusinessRuleException("no")).getStatus()).isEqualTo(422);
        assertThat(handler.conflict(new ConflictException("dup")).getStatus()).isEqualTo(409);
        assertThat(handler.dataConflict(new DataIntegrityViolationException("x")).getStatus()).isEqualTo(409);
        assertThat(handler.badCredentials(new BadCredentialsException("x")).getStatus()).isEqualTo(401);
        assertThat(handler.accessDenied(new AccessDeniedException("x")).getStatus()).isEqualTo(403);
        assertThat(handler.unexpected(new RuntimeException("boom")).getStatus()).isEqualTo(500);
    }

    @Test
    void theClientNeverSeesInternalDetails() {
        ProblemDetail unexpected = handler.unexpected(new RuntimeException("jdbc:mysql://secret-host password=abc"));
        assertThat(unexpected.getDetail()).doesNotContain("secret-host").doesNotContain("password");

        ProblemDetail login = handler.badCredentials(new BadCredentialsException("user not found: a@b.c"));
        assertThat(login.getDetail()).isEqualTo("Invalid email or password");
    }

    @Test
    void notFoundMessageNamesTheThing() {
        assertThat(handler.notFound(new NotFoundException("Product", 5L)).getDetail()).isEqualTo("Product 5 was not found");
    }

    @Test
    void tooManyAttemptsGives429WithARetryAfterHeader() {
        var response = handler.tooManyRequests(new TooManyRequestsException("slow down", 120));
        assertThat(response.getStatusCode().value()).isEqualTo(429);
        assertThat(response.getHeaders().getFirst("Retry-After")).isEqualTo("120");
        assertThat(response.getBody().getDetail()).isEqualTo("slow down");
    }
}
