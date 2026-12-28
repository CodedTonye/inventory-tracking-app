package com.inventory.inventorytrackingapp.data.repository;

import com.inventory.inventorytrackingapp.data.entity.Business;
import org.springframework.data.jpa.repository.JpaRepository;
public interface BusinessRepository extends JpaRepository<Business, Long> {
}
