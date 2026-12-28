package com.inventory.inventorytrackingapp.service;

import com.inventory.inventorytrackingapp.data.entity.Business;
import com.inventory.inventorytrackingapp.data.repository.BusinessRepository;
import com.inventory.inventorytrackingapp.dto.request.SettingsRequest;
import com.inventory.inventorytrackingapp.dto.response.SettingsResponse;
import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import com.inventory.inventorytrackingapp.exception.NotFoundException;
import com.inventory.inventorytrackingapp.security.CurrentUser;
import com.inventory.inventorytrackingapp.util.Names;
import java.math.BigDecimal;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Locale;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
@Service
@Transactional(readOnly = true)
public class SettingsService {

    private final BusinessRepository businesses;
    private final CurrentUser currentUser;

    public SettingsService(BusinessRepository businesses, CurrentUser currentUser) {
        this.businesses = businesses;
        this.currentUser = currentUser;
    }

    public SettingsResponse get() {
        return SettingsResponse.from(find(currentUser.businessId()));
    }

    @Transactional
    public SettingsResponse update(SettingsRequest request) {
        Business business = find(currentUser.businessId());
        business.setName(Names.requireValid(request.name(), "Business name"));
        business.setCurrency(validCurrency(request.currency()));
        business.setTimezone(validZone(request.timezone()));
        business.setDefaultLowStockPct(request.defaultLowStockPct());
        return SettingsResponse.from(business);
    }

    /** Used by the alert rules; takes the business id so it also works in background jobs. */
    public BigDecimal defaultLowStockPct(Long businessId) {
        return find(businessId).getDefaultLowStockPct();
    }

    /** Today's calendar date in the business's configured time zone. */
    public LocalDate today(Long businessId) {
        return LocalDate.now(ZoneId.of(find(businessId).getTimezone()));
    }

    public static final String SUPPORTED_CURRENCY = "NGN";

    /** Accepts only NGN (Nigerian Naira). */
    public static String validCurrency(String code) {
        if (code == null || !SUPPORTED_CURRENCY.equals(code.trim().toUpperCase(Locale.ROOT))) {
            throw new BusinessRuleException("Only NGN currency is supported");
        }
        return SUPPORTED_CURRENCY;
    }

    public static String validZone(String timezone) {
        try {
            return ZoneId.of(timezone.trim()).getId();
        } catch (DateTimeException ex) {
            throw new BusinessRuleException("Unknown time zone: " + timezone);
        }
    }

    private Business find(Long id) {
        return businesses.findById(id).orElseThrow(() -> new NotFoundException("Business", id));
    }
}
