-- ADR 0009: uma conta é um local onde o dinheiro está, em espécie (CASH) ou num banco (BANK).
-- ADR 0010: valores em centavos inteiros.
-- ADR 0014: saldo inicial e data de abertura (data local), para que o histórico de saldo
-- não conte o saldo inicial antes de a conta existir.
CREATE TABLE accounts
(
    id               UUID         NOT NULL,
    owner_id         UUID         NOT NULL,
    label            VARCHAR(100) NOT NULL,
    account_type     VARCHAR(20)  NOT NULL,
    institution_name VARCHAR(120),
    -- Saldo atual: saldo inicial mais movimentações e transferências.
    balance          INTEGER      NOT NULL,
    opening_balance  INTEGER      NOT NULL,
    opened_on        DATE         NOT NULL,
    created_at       TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at       TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    CONSTRAINT pk_accounts PRIMARY KEY (id),
    CONSTRAINT fk_accounts_on_owner FOREIGN KEY (owner_id) REFERENCES users (id),
    CONSTRAINT chk_accounts_type CHECK (account_type IN ('CASH', 'BANK')),
    CONSTRAINT chk_accounts_cash_without_institution CHECK (account_type = 'BANK' OR institution_name IS NULL)
);

-- O nome é único por usuário junto com a instituição, sem diferenciar maiúsculas:
-- "Reserva" do "Nubank" só existe uma vez, mas "Reserva" do "Itaú" é outra conta.
-- Instituição nula conta como um valor, então duas contas "Espécie" sem instituição colidem.
CREATE UNIQUE INDEX uq_accounts_owner_label_institution
    ON accounts (owner_id, lower(label), lower(coalesce(institution_name, '')));

-- O histórico de saldo procura contas abertas depois de cada mês.
CREATE INDEX idx_accounts_owner_opened_on ON accounts (owner_id, opened_on);
