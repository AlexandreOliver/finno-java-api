-- ADR 0011: movimentações e transferências guardam a data e hora local em que aconteceram
-- e o fuso IANA de quem as registrou.
--
-- Até aqui paid_at e executed_at guardavam o instante do início do dia em
-- America/Sao_Paulo, gravado em UTC. A conversão abaixo recupera a hora local nesse fuso
-- (00:00). Os dados são fictícios, então a hora original, que nunca foi guardada, não
-- faz falta.
ALTER TABLE transactions
    ADD COLUMN time_zone VARCHAR(64) NOT NULL DEFAULT 'America/Sao_Paulo';

UPDATE transactions
SET paid_at = date_trunc('minute', (paid_at AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo');

ALTER TABLE transactions
    ALTER COLUMN time_zone DROP DEFAULT;

ALTER TABLE transfers
    ADD COLUMN time_zone VARCHAR(64) NOT NULL DEFAULT 'America/Sao_Paulo';

UPDATE transfers
SET executed_at = date_trunc('minute', (executed_at AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo');

ALTER TABLE transfers
    ALTER COLUMN time_zone DROP DEFAULT;

-- Filtros e listagens por período usam a data local.
CREATE INDEX idx_transactions_paid_at ON transactions (paid_at);
CREATE INDEX idx_transfers_executed_at ON transfers (executed_at);
