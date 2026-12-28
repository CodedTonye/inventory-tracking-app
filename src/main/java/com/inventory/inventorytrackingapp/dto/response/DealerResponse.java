package com.inventory.inventorytrackingapp.dto.response;

import com.inventory.inventorytrackingapp.data.entity.Dealer;
import java.math.BigDecimal;
public record DealerResponse(Long id, String name, String phone, String email, String address,
                             String paymentTerms, String notes, BigDecimal outstandingBalance) {

    public static DealerResponse from(Dealer d, BigDecimal balance) {
        return new DealerResponse(d.getId(), d.getName(), d.getPhone(), d.getEmail(), d.getAddress(),
                d.getPaymentTerms(), d.getNotes(), balance == null ? BigDecimal.ZERO : balance);
    }
}
