-- ADR 0037: um investimento com liquidez pode contar como saldo disponível. Desligada por padrão: sem a
-- marca, o investimento fica em "Investido". Só faz sentido num investimento que não é reserva, porque
-- a reserva nunca é disponível e as outras contas sempre são.
ALTER TABLE accounts ADD COLUMN counts_as_available BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE accounts ADD CONSTRAINT chk_accounts_available_investment
    CHECK (NOT counts_as_available OR (account_type = 'INVESTMENT' AND NOT emergency_reserve));
