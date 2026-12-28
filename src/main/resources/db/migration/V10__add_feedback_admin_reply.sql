-- V10: Developer/admin reply note and timestamp shown back to the user on "Help us build better".
ALTER TABLE feedback
    ADD COLUMN admin_reply TEXT        NULL,
    ADD COLUMN replied_at  DATETIME(6) NULL;
