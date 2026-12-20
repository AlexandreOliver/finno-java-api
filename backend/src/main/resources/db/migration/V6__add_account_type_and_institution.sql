ALTER TABLE accounts
    ADD COLUMN account_type VARCHAR(20);

UPDATE accounts
SET account_type = 'CASH'
WHERE account_type IS NULL;

ALTER TABLE accounts
    ALTER COLUMN account_type SET NOT NULL;

ALTER TABLE accounts
    ADD COLUMN institution_name VARCHAR(120);

ALTER TABLE accounts
    ADD CONSTRAINT chk_accounts_type
        CHECK (account_type IN ('CASH', 'BANK'));
