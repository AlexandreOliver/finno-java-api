-- ADR 0025: cartão de crédito como um tipo de conta. O saldo do cartão é o que se deve (negativo).
-- O dia de fechamento decide em qual fatura cada parcela cai; o de vencimento, quando a fatura
-- deve ser paga. Dias de 1 a 31: em meses mais curtos, valem como o último dia do mês.
ALTER TABLE accounts ADD COLUMN closing_day INTEGER;
ALTER TABLE accounts ADD COLUMN due_day INTEGER;

ALTER TABLE accounts DROP CONSTRAINT chk_accounts_type;
ALTER TABLE accounts ADD CONSTRAINT chk_accounts_type CHECK (account_type IN ('CASH', 'BANK', 'CREDIT_CARD'));

-- Cartão e banco podem ter instituição; dinheiro em espécie, não.
ALTER TABLE accounts DROP CONSTRAINT chk_accounts_cash_without_institution;
ALTER TABLE accounts ADD CONSTRAINT chk_accounts_cash_without_institution
    CHECK (account_type <> 'CASH' OR institution_name IS NULL);

-- Só o cartão tem fechamento e vencimento, e ele sempre tem os dois.
ALTER TABLE accounts ADD CONSTRAINT chk_accounts_card_days CHECK (
    (account_type = 'CREDIT_CARD') = (closing_day IS NOT NULL)
        AND (account_type = 'CREDIT_CARD') = (due_day IS NOT NULL)
        AND (closing_day IS NULL OR closing_day BETWEEN 1 AND 31)
        AND (due_day IS NULL OR due_day BETWEEN 1 AND 31)
    );
