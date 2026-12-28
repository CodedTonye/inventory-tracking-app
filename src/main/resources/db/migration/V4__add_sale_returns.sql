-- V4: supports partial and full customer returns and tracks refunded amounts on sales.
ALTER TABLE sale_item ADD COLUMN qty_returned INT NOT NULL DEFAULT 0;
ALTER TABLE sale ADD COLUMN refunded_amount DECIMAL(15,2) NOT NULL DEFAULT 0;
