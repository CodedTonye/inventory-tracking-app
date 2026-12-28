-- V11: Composite indexes for fast multi-tenant reporting, dashboards, and ledgers at scale.
CREATE INDEX ix_sale_business_status_sold ON sale (business_id, status, sold_at);
CREATE INDEX ix_purchase_business_status  ON purchase (business_id, status, id);
CREATE INDEX ix_stock_movement_biz_time   ON stock_movement (business_id, created_at);
