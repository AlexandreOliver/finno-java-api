-- ADR 0009: uma conta é um local onde o dinheiro está (espécie ou um banco). O nome é
-- único por usuário junto com a instituição: "Reserva" do "Nubank" só pode existir uma
-- vez, mas "Reserva" do "Itaú" é outra conta. Contas em espécie não têm instituição.

-- Normaliza o que já existe, como o serviço passa a fazer.
UPDATE accounts
SET label            = btrim(regexp_replace(label, '\s+', ' ', 'g')),
    institution_name = NULLIF(btrim(regexp_replace(institution_name, '\s+', ' ', 'g')), '');

UPDATE accounts
SET institution_name = NULL
WHERE account_type = 'CASH';

-- Os dados são fictícios, mas nomes repetidos impediriam o índice: recebem um sufixo.
WITH ranked AS (SELECT id,
                       row_number() OVER (
                           PARTITION BY owner_id, lower(label), lower(coalesce(institution_name, ''))
                           ORDER BY created_at, id) AS position
                FROM accounts)
UPDATE accounts
SET label = left(accounts.label, 90) || ' (' || ranked.position || ')'
FROM ranked
WHERE accounts.id = ranked.id
  AND ranked.position > 1;

ALTER TABLE accounts
    ADD CONSTRAINT chk_accounts_cash_without_institution
        CHECK (account_type = 'BANK' OR institution_name IS NULL);

-- Sem diferenciar maiúsculas; instituição nula conta como um valor: duas contas "Espécie" sem
-- instituição colidem, mas "Espécie" e "Carteira" podem coexistir.
CREATE UNIQUE INDEX uq_accounts_owner_label_institution
    ON accounts (owner_id, lower(label), lower(coalesce(institution_name, '')));
