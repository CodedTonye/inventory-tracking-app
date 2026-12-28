-- V3: lets a client label a checkout with an Idempotency-Key so a retried request cannot sell twice.
-- NULL keys are allowed many times; a non-null key can be used once per business.
ALTER TABLE sale ADD COLUMN idempotency_key VARCHAR(64) NULL;
CREATE UNIQUE INDEX uq_sale_business_idempotency ON sale (business_id, idempotency_key);
