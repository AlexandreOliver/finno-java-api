-- Conferência antes da V8 (ADR 0024). Só lê: pode rodar no SQL Editor da Neon, no banco em uso.
-- Cada linha deve dar 0, com uma exceção explicada em "copia_alterada_depois" e "copia_excluida_depois".
SELECT 'conta_com_saldo_diferente_do_livro' AS verificacao, count(*) AS quantidade
FROM accounts a
WHERE a.balance <> a.opening_balance
    + coalesce((SELECT sum(e.amount) FROM ledger_entries e WHERE e.account_id = a.id), 0)
UNION ALL
-- Receitas e despesas antigas cuja cópia no livro-razão tem outros dados.
SELECT 'transacao_copia_alterada_depois', count(*)
FROM legacy_transactions t
         JOIN movements m ON m.id = t.id
         JOIN ledger_entries e ON e.movement_id = m.id
WHERE m.kind <> t.type
   OR m.amount <> t.amount
   OR m.description <> t.description
   OR m.category_id <> t.category_id
   OR m.occurred_at <> t.paid_at
   OR e.account_id <> t.account_id
UNION ALL
-- Receitas e despesas antigas que não estão mais no livro-razão.
SELECT 'transacao_copia_excluida_depois', count(*)
FROM legacy_transactions t
WHERE NOT EXISTS (SELECT 1 FROM movements m WHERE m.id = t.id)
UNION ALL
-- Transferências antigas cuja cópia tem outro valor, data ou contas.
SELECT 'transferencia_copia_alterada_depois', count(*)
FROM legacy_transfers tr
         JOIN movements m ON m.id = tr.id
WHERE m.kind <> 'TRANSFERENCIA'
   OR m.amount <> tr.amount
   OR m.occurred_at <> tr.executed_at
   OR NOT EXISTS (SELECT 1 FROM ledger_entries e
                  WHERE e.movement_id = m.id AND e.account_id = tr.source_account_id AND e.amount = -tr.amount)
   OR NOT EXISTS (SELECT 1 FROM ledger_entries e
                  WHERE e.movement_id = m.id AND e.account_id = tr.target_account_id AND e.amount = tr.amount)
UNION ALL
SELECT 'transferencia_copia_excluida_depois', count(*)
FROM legacy_transfers tr
WHERE NOT EXISTS (SELECT 1 FROM movements m WHERE m.id = tr.id);
