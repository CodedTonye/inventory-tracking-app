package com.inventory.inventorytrackingapp.util;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import java.math.BigDecimal;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

class UtilTest {

    @Test
    void moneyAcceptsTheLimitAndRejectsAnythingAbove() {
        assertThat(Money.requireWithinLimit(Money.MAX, "x")).isEqualByComparingTo("9999999999999.99");
        assertThatThrownBy(() -> Money.requireWithinLimit(new BigDecimal("10000000000000.00"), "The sale amount"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("The sale amount is too large");
    }

    @Test
    void pagesKeepsOnlyWhitelistedSortFields() {
        Pageable requested = PageRequest.of(2, 10, Sort.by("name").and(Sort.by("passwordHash")));
        Pageable safe = Pages.restrict(requested, Set.of("name"), Sort.by("id"));
        assertThat(safe.getSort().stream().map(Sort.Order::getProperty)).containsExactly("name");
        assertThat(safe.getPageNumber()).isEqualTo(2);
    }

    @Test
    void pagesFallsBackWhenNoAllowedSortIsGiven() {
        Pageable safe = Pages.restrict(PageRequest.of(0, 10, Sort.by("nonsense")), Set.of("name"), Sort.by("id"));
        assertThat(safe.getSort().stream().map(Sort.Order::getProperty)).containsExactly("id");
    }

    @Test
    void pagesCapsThePageSize() {
        Pageable safe = Pages.restrict(PageRequest.of(0, 5000), Set.of(), Sort.unsorted());
        assertThat(safe.getPageSize()).isEqualTo(100);
    }

    @Test
    void namesRequireAtLeastThreeLettersAndAllowSpaceAfterThreeLetters() {
        assertThat(Names.requireValid("Abc", "User name")).isEqualTo("Abc");
        assertThat(Names.requireValid("Amaka Okafor", "User name")).isEqualTo("Amaka Okafor");
        assertThat(Names.requireValid("Ada Obi", "User name")).isEqualTo("Ada Obi");
        assertThat(Names.requireValid("  Ada   Obi  ", "User name")).isEqualTo("Ada Obi");
        assertThat(Names.requireValid("José Silva", "User name")).isEqualTo("José Silva");
        assertThat(Names.requireValid("Shop-A12 Market", "Business name")).isEqualTo("Shop-A12 Market");

        for (String bad : new String[] {null, "", "   ", "Al", "A b c", "Al Obi", "123", "---", "A12", "ab\n\rc", "Amaka\tOkafor"}) {
            assertThat(Names.isValid(bad)).as("should reject: %s", bad).isFalse();
        }
    }

    @Test
    void emailsAndBcryptByteLimitsAreValidated() {
        assertThat(Names.isValidEmail("Owner@Shop.Test")).isTrue();
        assertThat(Names.isValidEmail("  Owner@Shop.Test ")).isFalse();
        assertThat(Names.isValidEmail("owner @shop.test")).isFalse();
        assertThat(Names.isValidEmail("user@localhost")).isFalse();
        assertThat(Names.isValidEmail("a..b@shop.com")).isFalse();
        assertThat(Names.isValidEmail("bad@")).isFalse();

        assertThat(Names.fitsBcrypt("a".repeat(72))).isTrue();
        assertThat(Names.fitsBcrypt("a".repeat(73))).isFalse();
        // 25 4-byte emojis = 100 UTF-8 bytes, even though length() is 50 chars
        assertThat(Names.fitsBcrypt("\uD83D\uDE00".repeat(25))).isFalse();
    }
}
