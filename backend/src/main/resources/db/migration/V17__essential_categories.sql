-- ADR 0040: as categorias de despesa que cada usuário considera essenciais. Fica numa tabela à parte
-- porque as categorias do sistema são compartilhadas. Sem linha, a categoria não é essencial.
CREATE TABLE essential_categories
(
    owner_id    UUID NOT NULL,
    category_id UUID NOT NULL,
    CONSTRAINT pk_essential_categories PRIMARY KEY (owner_id, category_id),
    CONSTRAINT fk_essential_categories_on_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_essential_categories_on_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE CASCADE
);
