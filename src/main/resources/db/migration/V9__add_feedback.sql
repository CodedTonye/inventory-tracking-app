-- V9: User reviews, star ratings, complaints, and suggestions ("Help us build better").
CREATE TABLE feedback (
    id          BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    business_id BIGINT       NOT NULL,
    user_id     BIGINT       NOT NULL,
    author_name VARCHAR(120) NOT NULL,
    type        VARCHAR(24)  NOT NULL,
    category    VARCHAR(60)  NULL,
    rating      INT          NULL,
    subject     VARCHAR(160) NOT NULL,
    message     TEXT         NOT NULL,
    status      VARCHAR(24)  NOT NULL DEFAULT 'RECEIVED',
    created_at  DATETIME(6)  NOT NULL,
    CONSTRAINT fk_feedback_business FOREIGN KEY (business_id) REFERENCES business(id),
    CONSTRAINT fk_feedback_user     FOREIGN KEY (user_id)     REFERENCES app_user(id)
);

CREATE INDEX ix_feedback_business_created ON feedback (business_id, created_at);
