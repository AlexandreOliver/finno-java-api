-- ADR 0020: livro-razão. Cada movimentação (receita, despesa ou transferência) é um cabeçalho
-- em movements, e o efeito dela no dinheiro são linhas por conta em ledger_entries, com sinal.
-- Uma receita ou despesa tem uma linha; uma transferência tem duas, que somam zero.
-- Esta migração cria as tabelas, copia os dados de transactions e transfers com os mesmos ids
-- e guarda as tabelas antigas como legacy_*, sem chaves estrangeiras, até a migração que as apaga.

CREATE TABLE movements
(
    id          UUID         NOT NULL,
    owner_id    UUID         NOT NULL,
    kind        VARCHAR(20)  NOT NULL,
    -- Obrigatória em receitas e despesas; opcional em transferências (ADR 0007).
    description VARCHAR(200),
    -- Receitas e despesas têm categoria; transferências não (ADR 0007 e 0008).
    category_id UUID,
    -- Valor nominal, positivo, em centavos (ADR 0010). O sinal fica nas linhas.
    amount      INTEGER      NOT NULL,
    -- Data e hora local em que aconteceu e o fuso IANA de quem registrou (ADR 0011).
    occurred_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    time_zone   VARCHAR(64)  NOT NULL,
    created_at  TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    CONSTRAINT pk_movements PRIMARY KEY (id),
    CONSTRAINT fk_movements_on_owner FOREIGN KEY (owner_id) REFERENCES users (id),
    CONSTRAINT fk_movements_on_category FOREIGN KEY (category_id) REFERENCES categories (id),
    CONSTRAINT chk_movements_kind CHECK (kind IN ('ENTRADA', 'SAIDA', 'TRANSFERENCIA')),
    CONSTRAINT chk_movements_positive_amount CHECK (amount > 0),
    CONSTRAINT chk_movements_category_by_kind CHECK ((kind = 'TRANSFERENCIA') = (category_id IS NULL)),
    CONSTRAINT chk_movements_description_by_kind CHECK (kind = 'TRANSFERENCIA' OR description IS NOT NULL)
);

-- Listagens e resumos filtram pelo dono e pelo período.
CREATE INDEX idx_movements_owner_occurred_at ON movements (owner_id, occurred_at);
CREATE INDEX idx_movements_category ON movements (category_id);

CREATE TABLE ledger_entries
(
    id          UUID    NOT NULL,
    movement_id UUID    NOT NULL,
    account_id  UUID    NOT NULL,
    -- Positivo entra na conta, negativo sai, em centavos.
    amount      INTEGER NOT NULL,
    -- Cópia da data local do cabeçalho, para somar por conta e mês sem juntar as tabelas.
    occurred_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    CONSTRAINT pk_ledger_entries PRIMARY KEY (id),
    CONSTRAINT fk_ledger_entries_on_movement FOREIGN KEY (movement_id) REFERENCES movements (id) ON DELETE CASCADE,
    CONSTRAINT fk_ledger_entries_on_account FOREIGN KEY (account_id) REFERENCES accounts (id),
    CONSTRAINT chk_ledger_entries_nonzero CHECK (amount <> 0)
);

CREATE INDEX idx_ledger_entries_movement ON ledger_entries (movement_id);
-- Saldo e histórico por conta: somas por conta e período.
CREATE INDEX idx_ledger_entries_account_occurred_at ON ledger_entries (account_id, occurred_at);

-- Receitas e despesas. A tabela antiga não guardava quando cada uma foi registrada, então
-- created_at recebe o momento da migração.
INSERT INTO movements (id, owner_id, kind, description, category_id, amount, occurred_at, time_zone, created_at)
SELECT t.id, a.owner_id, t.type, t.description, t.category_id, t.amount, t.paid_at, t.time_zone,
       now() AT TIME ZONE 'UTC'
FROM transactions t
         JOIN accounts a ON a.id = t.account_id;

INSERT INTO ledger_entries (id, movement_id, account_id, amount, occurred_at)
SELECT gen_random_uuid(), t.id, t.account_id,
       CASE WHEN t.type = 'ENTRADA' THEN t.amount ELSE -t.amount END,
       t.paid_at
FROM transactions t;

-- Transferências: o dono é o da conta de origem, como antes (ADR 0007).
INSERT INTO movements (id, owner_id, kind, description, category_id, amount, occurred_at, time_zone, created_at)
SELECT tr.id, a.owner_id, 'TRANSFERENCIA', tr.description, NULL, tr.amount, tr.executed_at, tr.time_zone,
       tr.created_at
FROM transfers tr
         JOIN accounts a ON a.id = tr.source_account_id;

INSERT INTO ledger_entries (id, movement_id, account_id, amount, occurred_at)
SELECT gen_random_uuid(), tr.id, tr.source_account_id, -tr.amount, tr.executed_at
FROM transfers tr
UNION ALL
SELECT gen_random_uuid(), tr.id, tr.target_account_id, tr.amount, tr.executed_at
FROM transfers tr;

-- O saldo guardado de cada conta deve ser o saldo inicial mais a soma das suas linhas.
-- Se alguma conta não bater, a migração falha e nada desta versão é aplicado.
DO
$$
    DECLARE
        mismatches INTEGER;
    BEGIN
        SELECT count(*)
        INTO mismatches
        FROM accounts a
        WHERE a.balance <> a.opening_balance
            + coalesce((SELECT sum(e.amount) FROM ledger_entries e WHERE e.account_id = a.id), 0);
        IF mismatches > 0 THEN
            RAISE EXCEPTION 'Livro-razão: % conta(s) com saldo diferente do saldo inicial mais as linhas.', mismatches;
        END IF;
    END
$$;

-- As tabelas antigas ficam guardadas, sem uso e sem chaves estrangeiras, para que excluir uma
-- conta ou categoria não esbarre nelas. Uma migração posterior as apaga.
ALTER TABLE transactions RENAME TO legacy_transactions;
ALTER TABLE legacy_transactions DROP CONSTRAINT fk_transactions_on_account;
ALTER TABLE legacy_transactions DROP CONSTRAINT fk_transactions_on_category;

ALTER TABLE transfers RENAME TO legacy_transfers;
ALTER TABLE legacy_transfers DROP CONSTRAINT fk_transfers_on_source_account;
ALTER TABLE legacy_transfers DROP CONSTRAINT fk_transfers_on_target_account;
