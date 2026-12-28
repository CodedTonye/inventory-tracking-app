package com.inventory.inventorytrackingapp.util;

import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Shared validation rules for business/user names, emails, and BCrypt password limits.
 * Names allow spaces after at least 3 letters (e.g. "Amaka Okafor", "Ada Obi"), while rejecting
 * single-letter spaced patterns like "A b c" or "Al Obi".
 */
public final class Names {

    public static final int MIN_LETTERS = 3;
    public static final int MAX_LENGTH = 255;
    public static final int MAX_BCRYPT_BYTES = 72;

    private static final Pattern WHITESPACE = Pattern.compile("\\s+");
    private static final Pattern EMAIL = Pattern.compile(
            "^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$");

    private Names() {
    }

    public static boolean containsWhitespace(String raw) {
        return raw != null && raw.codePoints().anyMatch(Character::isWhitespace);
    }

    /** Trims leading/trailing whitespace and collapses internal spaces to a single space. */
    public static String normalize(String raw) {
        if (raw == null) {
            return null;
        }
        return WHITESPACE.matcher(raw.trim()).replaceAll(" ");
    }

    /**
     * A valid business or user name has no control characters, is at most 255 characters after normalization,
     * and starts with at least 3 letters before any space (so "Amaka Okafor", "Ada Obi", "Abc" are valid,
     * while "A b c", "Al Obi", "123", "---" are rejected).
     */
    public static boolean isValid(String raw) {
        if (raw == null || raw.isBlank()) {
            return false;
        }
        if (raw.codePoints().anyMatch(Character::isISOControl)) {
            return false;
        }
        String normalized = normalize(raw);
        if (normalized.length() < MIN_LETTERS || normalized.length() > MAX_LENGTH) {
            return false;
        }
        int firstSpace = normalized.indexOf(' ');
        String firstSegment = firstSpace >= 0 ? normalized.substring(0, firstSpace) : normalized;
        long firstSegmentLetters = firstSegment.codePoints().filter(Character::isLetter).count();
        return firstSegmentLetters >= MIN_LETTERS;
    }

    public static String requireValid(String raw, String fieldLabel) {
        if (!isValid(raw)) {
            throw new BusinessRuleException(
                    fieldLabel + " must have at least " + MIN_LETTERS + " letters before any space (e.g. Ada Obi)");
        }
        return normalize(raw);
    }

    public static String normalizeEmail(String raw) {
        return raw == null ? null : raw.toLowerCase(Locale.ROOT);
    }

    public static boolean isValidEmail(String raw) {
        if (raw == null || raw.isEmpty() || containsWhitespace(raw)) {
            return false;
        }
        String normalized = normalizeEmail(raw);
        if (normalized.length() > MAX_LENGTH) {
            return false;
        }
        if (normalized.contains("..") || normalized.startsWith(".") || normalized.contains(".@")) {
            return false;
        }
        return EMAIL.matcher(normalized).matches();
    }

    public static String requireValidEmail(String raw) {
        if (containsWhitespace(raw)) {
            throw new BusinessRuleException("Email address must not contain spaces");
        }
        if (!isValidEmail(raw)) {
            throw new BusinessRuleException("Please provide a valid email address");
        }
        return normalizeEmail(raw);
    }

    /** BCrypt only accepts up to 72 UTF-8 bytes; longer inputs can throw in Spring Security's BCryptPasswordEncoder. */
    public static boolean fitsBcrypt(String password) {
        return password != null && password.getBytes(StandardCharsets.UTF_8).length <= MAX_BCRYPT_BYTES;
    }
}
