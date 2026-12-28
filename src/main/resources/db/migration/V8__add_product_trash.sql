-- V8: 30-day Trash bin retention for deleted products with safe SKU release on permanent purge.
ALTER TABLE product
    ADD COLUMN deleted_at DATETIME(6) NULL,
    ADD COLUMN purged     BOOLEAN     NOT NULL DEFAULT FALSE;

UPDATE product SET deleted_at = NOW(6) WHERE active = FALSE AND deleted_at IS NULL;

CREATE INDEX ix_product_business_trash ON product (business_id, active, purged, deleted_at);
