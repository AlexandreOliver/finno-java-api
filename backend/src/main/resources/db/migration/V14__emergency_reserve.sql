-- ADR 0030: contas de investimento (CDB, Tesouro, poupança) e a marca de reserva de emergência.
-- Qualquer conta que não seja cartão pode ser reserva; o saldo delas é a reserva das metas e do
-- critério de reserva mínima. Os rendimentos são lançados pelo usuário como receita, na categoria
-- do sistema "Rendimentos".
ALTER TABLE accounts DROP CONSTRAINT chk_accounts_type;
ALTER TABLE accounts ADD CONSTRAINT chk_accounts_type CHECK (account_type IN ('CASH', 'BANK', 'INVESTMENT', 'CREDIT_CARD'));

ALTER TABLE accounts ADD COLUMN emergency_reserve BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE accounts ADD CONSTRAINT chk_accounts_reserve_not_card
    CHECK (NOT (emergency_reserve AND account_type = 'CREDIT_CARD'));

INSERT INTO categories (id, label, description, applies_to, owner_id)
SELECT gen_random_uuid(), 'Rendimentos', 'Juros e rendimentos de investimentos', 'ENTRADA', NULL
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE owner_id IS NULL AND lower(label) = 'rendimentos');
