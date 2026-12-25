-- ADR 0024: apaga as cópias das tabelas antigas que a V7 guardou como caminho de volta
-- (ADR 0020). Os números foram conferidos em produção contra o livro-razão antes desta versão.
-- Nada as referencia: a V7 tirou as chaves estrangeiras, e a aplicação não as usa.
DROP TABLE legacy_transactions;
DROP TABLE legacy_transfers;
