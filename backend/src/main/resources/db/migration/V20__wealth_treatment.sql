-- ADR 0043: cada conta diz como o dinheiro dela é tratado: disponível, só no patrimônio ou fora dele. As contas
-- que já existem ficam com o tratamento que tinham, e nenhuma vai para fora do patrimônio.
ALTER TABLE accounts ADD COLUMN wealth_treatment VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE';
UPDATE accounts SET wealth_treatment = 'NET_WORTH_ONLY'
WHERE emergency_reserve OR account_type = 'RECEIVABLE' OR (account_type = 'INVESTMENT' AND NOT counts_as_available);

ALTER TABLE accounts ADD CONSTRAINT chk_accounts_wealth_treatment
    CHECK (wealth_treatment IN ('AVAILABLE', 'NET_WORTH_ONLY', 'OUTSIDE'));
ALTER TABLE accounts ADD CONSTRAINT chk_accounts_wealth_treatment_by_kind
    CHECK (CASE
        WHEN account_type = 'CREDIT_CARD' THEN wealth_treatment = 'AVAILABLE'
        WHEN emergency_reserve OR account_type = 'RECEIVABLE' THEN wealth_treatment = 'NET_WORTH_ONLY'
        ELSE TRUE
    END);

-- counts_as_available continua, preenchida pela API a partir do tratamento, para a versão anterior dela
-- funcionar durante a publicação. Uma migração posterior pode apagá-la.

-- Uma transferência com categoria é uma recarga: o dinheiro sai do patrimônio e conta como despesa.
ALTER TABLE movements DROP CONSTRAINT chk_movements_category_by_kind;
ALTER TABLE movements ADD CONSTRAINT chk_movements_category_by_kind
    CHECK (CASE kind
        WHEN 'TRANSFERENCIA' THEN TRUE
        WHEN 'REEMBOLSO' THEN category_id IS NULL
        ELSE category_id IS NOT NULL
    END);
