-- Enforce NGN as the sole currency for all existing and future businesses.
UPDATE business SET currency = 'NGN' WHERE currency <> 'NGN';
ALTER TABLE business MODIFY COLUMN currency CHAR(3) NOT NULL DEFAULT 'NGN';
