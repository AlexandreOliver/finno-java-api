-- ADR 0027: metas de gasto e de receita. Uma meta é um valor por mês ou por ano, de uma
-- categoria ou do total, com vigência: vale do período de início até o de fim (ou sem fim).
-- Mudar ou encerrar a meta num período fecha a vigência e abre outra; os períodos passados
-- continuam comparados com o valor que valia neles. O progresso é calculado.
CREATE TABLE goals
(
    id          UUID        NOT NULL,
    owner_id    UUID        NOT NULL,
    kind        VARCHAR(20) NOT NULL,
    category_id UUID,
    period      VARCHAR(20) NOT NULL,
    amount      INTEGER     NOT NULL,
    -- Primeiro dia do primeiro mês (ou ano) em que vale.
    starts_on   DATE        NOT NULL,
    -- Primeiro dia do último mês (ou ano) em que vale; nulo quando não tem fim.
    ends_on     DATE,
    created_at  TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at  TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    CONSTRAINT pk_goals PRIMARY KEY (id),
    CONSTRAINT fk_goals_on_owner FOREIGN KEY (owner_id) REFERENCES users (id),
    CONSTRAINT fk_goals_on_category FOREIGN KEY (category_id) REFERENCES categories (id),
    CONSTRAINT chk_goals_kind CHECK (kind IN ('ENTRADA', 'SAIDA')),
    CONSTRAINT chk_goals_period CHECK (period IN ('MONTHLY', 'YEARLY')),
    CONSTRAINT chk_goals_positive_amount CHECK (amount > 0),
    CONSTRAINT chk_goals_starts_on CHECK (EXTRACT(DAY FROM starts_on) = 1),
    CONSTRAINT chk_goals_ends_on CHECK (ends_on IS NULL OR (EXTRACT(DAY FROM ends_on) = 1 AND ends_on >= starts_on))
);

CREATE INDEX idx_goals_owner ON goals (owner_id);
