-- ADR 0041: empréstimos a outras pessoas. O dinheiro emprestado fica numa conta RECEIVABLE ("A receber"),
-- uma por usuário, criada no primeiro empréstimo. Emprestar e receber de volta são transferências; o que
-- não volta vira uma despesa nessa conta.
ALTER TABLE accounts DROP CONSTRAINT chk_accounts_type;
ALTER TABLE accounts ADD CONSTRAINT chk_accounts_type
    CHECK (account_type IN ('CASH', 'BANK', 'INVESTMENT', 'CREDIT_CARD', 'RECEIVABLE'));

-- O dinheiro com outra pessoa não está à mão: não é reserva, e o saldo dela só muda por empréstimos.
ALTER TABLE accounts ADD CONSTRAINT chk_accounts_receivable
    CHECK (account_type <> 'RECEIVABLE' OR (NOT emergency_reserve AND opening_balance = 0));
CREATE UNIQUE INDEX uq_accounts_owner_receivable ON accounts (owner_id) WHERE account_type = 'RECEIVABLE';

-- Na devolução e na baixa, o empréstimo que elas abatem. Sem ON DELETE: um empréstimo com devoluções
-- não pode ser excluído antes delas.
ALTER TABLE movements ADD COLUMN loan_id UUID;
ALTER TABLE movements ADD CONSTRAINT fk_movements_on_loan FOREIGN KEY (loan_id) REFERENCES movements (id);
ALTER TABLE movements ADD CONSTRAINT chk_movements_loan
    CHECK (loan_id IS NULL OR (loan_id <> id AND kind IN ('TRANSFERENCIA', 'SAIDA')));
CREATE INDEX idx_movements_loan ON movements (loan_id) WHERE loan_id IS NOT NULL;

-- A outra pessoa de um empréstimo, copiada para as devoluções e baixas dele. Nula nas demais movimentações.
ALTER TABLE movements ADD COLUMN counterparty VARCHAR(100);
