-- V5: tracks product expiration dates and prevents duplicate expiry alert spam (6-month alert window).
ALTER TABLE product ADD COLUMN expiry_date DATE NULL;
ALTER TABLE product ADD COLUMN expiry_alerted BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX ix_product_business_expiry ON product (business_id, active, expiry_date);
