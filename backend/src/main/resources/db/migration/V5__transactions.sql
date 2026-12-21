-- ADR 0003: movimentações são receitas (ENTRADA) ou despesas (SAIDA) de uma conta.
-- ADR 0010: valor positivo em centavos inteiros.
-- ADR 0011: data e hora local em que aconteceu (paid_at) e o fuso IANA de quem registrou.
CREATE TABLE transactions
(
    id          UUID         NOT NULL,
    account_id  UUID         NOT NULL,
    category_id UUID         NOT NULL,
    type        VARCHAR(255) NOT NULL,
    description VARCHAR(200) NOT NULL,
    amount      INTEGER      NOT NULL,
    paid_at     TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    time_zone   VARCHAR(64)  NOT NULL,
    CONSTRAINT pk_transactions PRIMARY KEY (id),
    CONSTRAINT fk_transactions_on_account FOREIGN KEY (account_id) REFERENCES accounts (id),
    CONSTRAINT fk_transactions_on_category FOREIGN KEY (category_id) REFERENCES categories (id)
);

CREATE INDEX idx_transactions_category ON transactions (category_id);
-- Filtros e listagens por período usam a data local.
CREATE INDEX idx_transactions_paid_at ON transactions (paid_at);
-- ADR 0013: os resumos somam as movimentações do usuário por período. Como o dono é
-- alcançado pela conta, este índice faz as somas percorrerem só as contas do usuário.
CREATE INDEX idx_transactions_account_paid_at ON transactions (account_id, paid_at);
