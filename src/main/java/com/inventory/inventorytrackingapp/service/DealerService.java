package com.inventory.inventorytrackingapp.service;

import com.inventory.inventorytrackingapp.data.entity.Dealer;
import com.inventory.inventorytrackingapp.data.enums.PurchaseStatus;
import com.inventory.inventorytrackingapp.data.repository.DealerRepository;
import com.inventory.inventorytrackingapp.data.repository.PurchaseRepository;
import com.inventory.inventorytrackingapp.dto.request.DealerRequest;
import com.inventory.inventorytrackingapp.dto.response.DealerResponse;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
@Service
@Transactional(readOnly = true)
public class DealerService {

    /** Upper limit for the unpaged dealer list. */
    static final int MAX_LIST = 500;

    private final DealerRepository dealers;
    private final PurchaseRepository purchases;
    private final CurrentUser currentUser;

    public DealerService(DealerRepository dealers, PurchaseRepository purchases, CurrentUser currentUser) {
        this.dealers = dealers;
        this.purchases = purchases;
        this.currentUser = currentUser;
    }

    public List<DealerResponse> list() {
        Long bid = currentUser.businessId();
        List<Dealer> active = dealers.findByBusinessIdAndActiveTrueOrderByName(bid, PageRequest.of(0, MAX_LIST));
        Map<Long, BigDecimal> balances = new HashMap<>();
        for (PurchaseRepository.DealerBalance row : purchases.outstandingByDealer(bid, PurchaseStatus.OWING)) {
            if (row.getDealerId() != null) {
                balances.put(row.getDealerId(), row.getBalance());
            }
        }
        return active.stream()
                .map(d -> DealerResponse.from(d, balances.get(d.getId())))
                .toList();
    }

    public DealerResponse get(Long id) {
        return toResponse(find(id));
    }

    @Transactional
    public DealerResponse create(DealerRequest request) {
        Dealer dealer = new Dealer();
        dealer.setBusinessId(currentUser.businessId());
        apply(dealer, request);
        return toResponse(dealers.save(dealer));
    }

    @Transactional
    public DealerResponse update(Long id, DealerRequest request) {
        Dealer dealer = find(id);
        apply(dealer, request);
        return toResponse(dealer);
    }

    @Transactional
    public void archive(Long id) {
        find(id).setActive(false);
    }

    @Transactional
    public DealerResponse restore(Long id) {
        Dealer dealer = find(id);
        dealer.setActive(true);
        return toResponse(dealer);
    }

    private void apply(Dealer d, DealerRequest r) {
        d.setName(r.name().trim());
        d.setPhone(blankToNull(r.phone()));
        d.setEmail(blankToNull(r.email()));
        d.setAddress(blankToNull(r.address()));
        d.setPaymentTerms(blankToNull(r.paymentTerms()));
        d.setNotes(blankToNull(r.notes()));
    }

    private DealerResponse toResponse(Dealer d) {
        return DealerResponse.from(d,
                purchases.outstandingForDealer(d.getBusinessId(), d.getId(), PurchaseStatus.OWING));
    }

    private Dealer find(Long id) {
        return dealers.findByIdAndBusinessId(id, currentUser.businessId())
                .orElseThrow(() -> new NotFoundException("Dealer", id));
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
