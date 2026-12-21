-- ADR 0013: os resumos somam as movimentações do usuário por período. Como o dono é
-- alcançado pela conta, um índice por conta e data local deixa essas somas percorrerem
-- só as movimentações das contas do usuário no período pedido.
CREATE INDEX idx_transactions_account_paid_at ON transactions (account_id, paid_at);
