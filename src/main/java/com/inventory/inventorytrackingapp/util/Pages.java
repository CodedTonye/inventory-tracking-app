package com.inventory.inventorytrackingapp.util;

import java.util.Set;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

/**
 * Makes a client-supplied Pageable safe: only whitelisted sort fields are honoured (an unknown
 * field would otherwise cause a server error) and the page size is capped at 100.
 */
public final class Pages {

    public static final int MAX_PAGE_SIZE = 100;

    private Pages() {
    }

    public static Pageable restrict(Pageable pageable, Set<String> allowedSortFields, Sort fallback) {
        Sort safe = Sort.by(pageable.getSort().stream()
                .filter(order -> allowedSortFields.contains(order.getProperty()))
                .toList());
        if (safe.isEmpty()) {
            safe = fallback;
        }
        int size = Math.max(1, Math.min(pageable.getPageSize(), MAX_PAGE_SIZE));
        return PageRequest.of(Math.max(0, pageable.getPageNumber()), size, safe);
    }
}
