package com.inventory.inventorytrackingapp;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class InventoryTrackingAppApplication {

    public static void main(String[] args) {
        SpringApplication.run(InventoryTrackingAppApplication.class, args);
    }

}
