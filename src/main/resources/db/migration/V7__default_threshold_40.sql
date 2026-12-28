-- Set default low-stock alert threshold to 40% (owners can still customize in Settings).
ALTER TABLE business MODIFY COLUMN default_low_stock_pct DECIMAL(5,2) NOT NULL DEFAULT 40.00;
UPDATE business SET default_low_stock_pct = 40.00 WHERE default_low_stock_pct = 20.00;
