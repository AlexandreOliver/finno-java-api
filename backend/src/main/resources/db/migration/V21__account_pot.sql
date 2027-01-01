-- ADR 0044: a caixinha é dinheiro separado para um fim. Como ele já tem destino, nunca é disponível.
ALTER TABLE accounts DROP CONSTRAINT chk_accounts_type;
ALTER TABLE accounts ADD CONSTRAINT chk_accounts_type
    CHECK (account_type IN ('CASH', 'BANK', 'INVESTMENT', 'CREDIT_CARD', 'RECEIVABLE', 'POT'));
ALTER TABLE accounts ADD CONSTRAINT chk_accounts_pot_not_available
    CHECK (account_type <> 'POT' OR wealth_treatment <> 'AVAILABLE');
