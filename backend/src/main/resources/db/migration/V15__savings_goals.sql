-- ADR 0030: metas de poupança (guardar um percentual das receitas, ou um valor, por mês) e de
-- reserva de emergência (N meses do gasto médio, ou um valor). Usam a mesma vigência das outras
-- metas (ADR 0027). O valor passa a ser opcional: a poupança pode ser um percentual e a reserva,
-- um número de meses.
ALTER TABLE goals DROP CONSTRAINT chk_goals_kind;
ALTER TABLE goals ALTER COLUMN kind TYPE VARCHAR(30);
ALTER TABLE goals ADD CONSTRAINT chk_goals_kind CHECK (kind IN ('ENTRADA', 'SAIDA', 'SAVINGS', 'EMERGENCY_RESERVE'));

ALTER TABLE goals ALTER COLUMN amount DROP NOT NULL;
ALTER TABLE goals DROP CONSTRAINT chk_goals_positive_amount;
ALTER TABLE goals ADD CONSTRAINT chk_goals_positive_amount CHECK (amount IS NULL OR amount > 0);

-- Poupança: percentual das receitas (do total ou de uma categoria de receita).
ALTER TABLE goals ADD COLUMN percent INTEGER;
-- Reserva: quantos meses do gasto médio.
ALTER TABLE goals ADD COLUMN months INTEGER;
ALTER TABLE goals ADD CONSTRAINT chk_goals_percent CHECK (percent IS NULL OR percent BETWEEN 1 AND 100);
ALTER TABLE goals ADD CONSTRAINT chk_goals_months CHECK (months IS NULL OR months BETWEEN 1 AND 24);

ALTER TABLE goals ADD CONSTRAINT chk_goals_parameters CHECK (
    (kind IN ('ENTRADA', 'SAIDA') AND amount IS NOT NULL AND percent IS NULL AND months IS NULL)
    OR (kind = 'SAVINGS' AND period = 'MONTHLY' AND months IS NULL
        AND (amount IS NULL) <> (percent IS NULL))
    OR (kind = 'EMERGENCY_RESERVE' AND period = 'MONTHLY' AND category_id IS NULL AND percent IS NULL
        AND (amount IS NULL) <> (months IS NULL))
);
