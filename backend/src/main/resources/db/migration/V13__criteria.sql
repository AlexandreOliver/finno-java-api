-- ADR 0028: critérios da análise financeira. Cada critério é um tipo pronto, com parâmetros, que o
-- usuário marca como obrigatório (a opção que falha é descartada na simulação) ou desejável (a
-- opção perde pontos). A avaliação é calculada: nada do resultado é guardado.
CREATE TABLE criteria
(
    id           UUID        NOT NULL,
    owner_id     UUID        NOT NULL,
    kind         VARCHAR(30) NOT NULL,
    required     BOOLEAN     NOT NULL,
    -- Valor em centavos: sobra mínima, reserva mínima ou teto da fatura.
    amount_cents BIGINT,
    -- Porcentagem: taxa de poupança mínima ou peso máximo das parcelas.
    percent      INTEGER,
    -- Reserva mínima em meses de despesa.
    months       INTEGER,
    -- Cartão do teto da fatura; o critério some junto com o cartão.
    account_id   UUID,
    created_at   TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at   TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    CONSTRAINT pk_criteria PRIMARY KEY (id),
    CONSTRAINT fk_criteria_on_owner FOREIGN KEY (owner_id) REFERENCES users (id),
    CONSTRAINT fk_criteria_on_account FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE CASCADE,
    CONSTRAINT chk_criteria_kind CHECK (kind IN (
        'MIN_SURPLUS', 'MIN_RESERVE', 'CATEGORY_GOALS', 'TOTAL_SPENDING_GOALS', 'REVENUE_GOALS',
        'MIN_SAVINGS_RATE', 'MAX_INSTALLMENT_LOAD', 'CARD_INVOICE_CEILING'
    )),
    CONSTRAINT chk_criteria_amount CHECK (amount_cents IS NULL OR amount_cents >= 0),
    CONSTRAINT chk_criteria_percent CHECK (percent IS NULL OR percent BETWEEN 1 AND 100),
    CONSTRAINT chk_criteria_months CHECK (months IS NULL OR months BETWEEN 1 AND 60)
);

-- Um critério de cada tipo; no teto da fatura, um por cartão.
CREATE UNIQUE INDEX uq_criteria_owner_kind_account
    ON criteria (owner_id, kind, COALESCE(account_id, '00000000-0000-0000-0000-000000000000'));
