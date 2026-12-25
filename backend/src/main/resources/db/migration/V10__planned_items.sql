-- ADR 0026: receitas e despesas planejadas. Ficam fora do livro-razão: não mudam saldo nenhum.
-- planned_items guarda a regra (o que, quanto, onde e quando se repete); as ocorrências são
-- calculadas a partir dela, e planned_occurrences guarda só o que se fez com cada uma.
CREATE TABLE planned_items
(
    id           UUID         NOT NULL,
    owner_id     UUID         NOT NULL,
    kind         VARCHAR(20)  NOT NULL,
    description  VARCHAR(200) NOT NULL,
    amount       INTEGER      NOT NULL,
    account_id   UUID         NOT NULL,
    category_id  UUID         NOT NULL,
    frequency    VARCHAR(20)  NOT NULL,
    starts_on    DATE         NOT NULL,
    ends_on      DATE,
    installments INTEGER      NOT NULL DEFAULT 1,
    created_at   TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    updated_at   TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    CONSTRAINT pk_planned_items PRIMARY KEY (id),
    CONSTRAINT fk_planned_items_on_owner FOREIGN KEY (owner_id) REFERENCES users (id),
    CONSTRAINT fk_planned_items_on_account FOREIGN KEY (account_id) REFERENCES accounts (id),
    CONSTRAINT fk_planned_items_on_category FOREIGN KEY (category_id) REFERENCES categories (id),
    CONSTRAINT chk_planned_items_kind CHECK (kind IN ('ENTRADA', 'SAIDA')),
    CONSTRAINT chk_planned_items_positive_amount CHECK (amount > 0),
    CONSTRAINT chk_planned_items_frequency CHECK (frequency IN ('ONCE', 'MONTHLY', 'YEARLY')),
    -- Uma vez não tem fim; as que se repetem podem ter, nunca antes do início.
    CONSTRAINT chk_planned_items_ends_on CHECK (
        ends_on IS NULL OR (frequency <> 'ONCE' AND ends_on >= starts_on)
    ),
    -- Parcelas só numa despesa de uma vez; a regra do cartão fica no código, como nas transações.
    CONSTRAINT chk_planned_items_installments CHECK (
        installments BETWEEN 1 AND 48 AND (installments = 1 OR (kind = 'SAIDA' AND frequency = 'ONCE'))
    )
);

CREATE INDEX idx_planned_items_owner ON planned_items (owner_id);

-- O que se fez com uma ocorrência: lançada (com o lançamento criado) ou pulada. Sem linha aqui, a
-- ocorrência está pendente. Excluir o lançamento apaga a linha e a ocorrência volta a ficar pendente.
CREATE TABLE planned_occurrences
(
    id              UUID        NOT NULL,
    planned_item_id UUID        NOT NULL,
    due_on          DATE        NOT NULL,
    status          VARCHAR(20) NOT NULL,
    movement_id     UUID,
    created_at      TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    CONSTRAINT pk_planned_occurrences PRIMARY KEY (id),
    CONSTRAINT fk_planned_occurrences_on_item FOREIGN KEY (planned_item_id)
        REFERENCES planned_items (id) ON DELETE CASCADE,
    CONSTRAINT fk_planned_occurrences_on_movement FOREIGN KEY (movement_id)
        REFERENCES movements (id) ON DELETE CASCADE,
    CONSTRAINT uq_planned_occurrences_item_due_on UNIQUE (planned_item_id, due_on),
    CONSTRAINT chk_planned_occurrences_status CHECK (status IN ('REALIZED', 'SKIPPED')),
    CONSTRAINT chk_planned_occurrences_movement CHECK ((status = 'REALIZED') = (movement_id IS NOT NULL))
);

CREATE INDEX idx_planned_occurrences_movement ON planned_occurrences (movement_id);
