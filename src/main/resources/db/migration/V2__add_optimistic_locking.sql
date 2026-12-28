-- V2: optimistic locking for purchases and sales.
-- If two people change the same purchase or sale at the same moment (for example two managers
-- voiding the same sale), the second one now fails with a clear "conflict" error instead of
-- both succeeding and the stock being returned twice.
ALTER TABLE purchase ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE sale ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
