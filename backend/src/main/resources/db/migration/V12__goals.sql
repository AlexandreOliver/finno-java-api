-- ADR 0027: metas de gasto e de receita. Uma meta é um valor por mês ou por ano, de uma
-- categoria ou do total; o progresso é calculado a partir do livro-razão e dos planejados.
CREATE TABLE goals
(
    id          UUID        NOT NULL,
    owner_id    UUID        NOT NULL,
    kind        VARCHAR(20) NOT NULL,
    category_id UUID,
    period      VARCHAR(20) NOT NULL,
    amount      INTEGER     NOT NULL,
    created_at  TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at  TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    CONSTRAINT pk_goals PRIMARY KEY (id),
    CONSTRAINT fk_goals_on_owner FOREIGN KEY (owner_id) REFERENCES users (id),
    CONSTRAINT fk_goals_on_category FOREIGN KEY (category_id) REFERENCES categories (id),
    CONSTRAINT chk_goals_kind CHECK (kind IN ('ENTRADA', 'SAIDA')),
    CONSTRAINT chk_goals_period CHECK (period IN ('MONTHLY', 'YEARLY')),
    CONSTRAINT chk_goals_positive_amount CHECK (amount > 0)
);

-- Uma meta por tipo, período e categoria (ou total, sem categoria).
CREATE UNIQUE INDEX uq_goals_owner_kind_period_category
    ON goals (owner_id, kind, period, COALESCE(category_id, '00000000-0000-0000-0000-000000000000'::uuid));
