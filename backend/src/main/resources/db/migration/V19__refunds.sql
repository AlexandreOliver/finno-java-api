-- ADR 0042: reembolsos de compras no cartão. O reembolso é uma movimentação própria (REEMBOLSO), com uma
-- linha positiva onde o dinheiro entrou, ligada à compra. Não é receita, e o valor dele sai da despesa
-- da compra, na data dela.
ALTER TABLE movements DROP CONSTRAINT chk_movements_kind;
ALTER TABLE movements ADD CONSTRAINT chk_movements_kind
    CHECK (kind IN ('ENTRADA', 'SAIDA', 'TRANSFERENCIA', 'REEMBOLSO'));
ALTER TABLE movements DROP CONSTRAINT chk_movements_category_by_kind;
ALTER TABLE movements ADD CONSTRAINT chk_movements_category_by_kind
    CHECK ((kind IN ('TRANSFERENCIA', 'REEMBOLSO')) = (category_id IS NULL));

-- A compra reembolsada. Sem ON DELETE: uma compra com reembolsos não pode ser excluída antes deles.
ALTER TABLE movements ADD COLUMN refund_of_id UUID;
ALTER TABLE movements ADD CONSTRAINT fk_movements_on_refund_of FOREIGN KEY (refund_of_id) REFERENCES movements (id);
ALTER TABLE movements ADD CONSTRAINT chk_movements_refund_of
    CHECK ((kind = 'REEMBOLSO') = (refund_of_id IS NOT NULL) AND (refund_of_id IS NULL OR refund_of_id <> id));
CREATE INDEX idx_movements_refund_of ON movements (refund_of_id) WHERE refund_of_id IS NOT NULL;

-- Quanto da compra deve ter sido reembolsado, no total, para ela deixar de aguardar reembolso. Nulo sem espera.
ALTER TABLE movements ADD COLUMN refund_expected INTEGER;
ALTER TABLE movements ADD CONSTRAINT chk_movements_refund_expected
    CHECK (refund_expected IS NULL OR (kind = 'SAIDA' AND refund_expected BETWEEN 1 AND amount));

-- A parte de cada linha de despesa que já foi reembolsada, positiva: as somas de despesas a descontam.
ALTER TABLE ledger_entries ADD COLUMN refunded INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ledger_entries ADD CONSTRAINT chk_ledger_entries_refunded
    CHECK (refunded = 0 OR (refunded > 0 AND refunded <= -amount));
