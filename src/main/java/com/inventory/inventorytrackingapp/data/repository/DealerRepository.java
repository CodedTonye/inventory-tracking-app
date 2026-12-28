package com.inventory.inventorytrackingapp.data.repository;

import com.inventory.inventorytrackingapp.data.entity.Dealer;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
public interface DealerRepository extends JpaRepository<Dealer, Long> {

    Optional<Dealer> findByIdAndBusinessId(Long id, Long businessId);

    List<Dealer> findByBusinessIdAndActiveTrueOrderByName(Long businessId, Pageable pageable);
}
