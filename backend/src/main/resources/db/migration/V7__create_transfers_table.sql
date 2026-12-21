CREATE TABLE transfers
(
    id                UUID         NOT NULL,
    source_account_id UUID         NOT NULL,
    target_account_id UUID         NOT NULL,
    amount            INTEGER      NOT NULL,
    description       VARCHAR(200),
    executed_at       TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    created_at        TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    CONSTRAINT pk_transfers PRIMARY KEY (id),
    CONSTRAINT fk_transfers_on_source_account FOREIGN KEY (source_account_id) REFERENCES accounts (id),
    CONSTRAINT fk_transfers_on_target_account FOREIGN KEY (target_account_id) REFERENCES accounts (id),
    CONSTRAINT chk_transfers_distinct_accounts CHECK (source_account_id <> target_account_id),
    CONSTRAINT chk_transfers_positive_amount CHECK (amount > 0)
);

CREATE INDEX idx_transfers_source_account ON transfers (source_account_id);
CREATE INDEX idx_transfers_target_account ON transfers (target_account_id);
