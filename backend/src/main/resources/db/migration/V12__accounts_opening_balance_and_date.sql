-- ADR 0014: cada conta guarda o saldo inicial e a data de abertura (data local), para que
-- o histórico de saldo não conte o saldo inicial antes de a conta existir.
ALTER TABLE accounts
    ADD COLUMN opening_balance INTEGER,
    ADD COLUMN opened_on DATE;

-- O saldo inicial das contas existentes é o saldo atual menos tudo o que movimentações e
-- transferências mudaram nele.
UPDATE accounts a
SET opening_balance = a.balance
    - COALESCE((SELECT SUM(CASE WHEN t.type = 'ENTRADA' THEN t.amount ELSE -t.amount END)
                FROM transactions t WHERE t.account_id = a.id), 0)
    - COALESCE((SELECT SUM(tr.amount) FROM transfers tr WHERE tr.target_account_id = a.id), 0)
    + COALESCE((SELECT SUM(tr.amount) FROM transfers tr WHERE tr.source_account_id = a.id), 0);

-- A abertura é o dia da criação, ou o do primeiro lançamento, se for anterior.
-- created_at é um instante gravado em UTC.
UPDATE accounts a
SET opened_on = LEAST(
        a.created_at::date,
        (SELECT MIN(t.paid_at)::date FROM transactions t WHERE t.account_id = a.id),
        (SELECT MIN(tr.executed_at)::date FROM transfers tr
         WHERE tr.source_account_id = a.id OR tr.target_account_id = a.id)
    );

ALTER TABLE accounts
    ALTER COLUMN opening_balance SET NOT NULL,
    ALTER COLUMN opened_on SET NOT NULL;

-- O histórico de saldo procura contas abertas depois de cada mês.
CREATE INDEX idx_accounts_owner_opened_on ON accounts (owner_id, opened_on);
