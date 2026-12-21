-- ADR 0008: categorias do sistema (owner_id nulo) e do usuário, cada uma para um tipo de
-- movimentação (ENTRADA ou SAIDA).
CREATE TABLE categories
(
    id          UUID         NOT NULL,
    owner_id    UUID,
    label       VARCHAR(50)  NOT NULL,
    description VARCHAR(200) NOT NULL,
    applies_to  VARCHAR(20)  NOT NULL,
    CONSTRAINT pk_categories PRIMARY KEY (id),
    CONSTRAINT fk_categories_on_owner FOREIGN KEY (owner_id) REFERENCES users (id),
    CONSTRAINT chk_categories_applies_to CHECK (applies_to IN ('ENTRADA', 'SAIDA'))
);

-- Nome único sem diferenciar maiúsculas: entre as categorias do sistema e entre as de
-- cada usuário. O choque entre uma categoria do usuário e uma do sistema é verificado
-- pelo serviço, que responde 409.
CREATE UNIQUE INDEX uq_categories_system_label ON categories (lower(label)) WHERE owner_id IS NULL;
CREATE UNIQUE INDEX uq_categories_owner_label ON categories (owner_id, lower(label)) WHERE owner_id IS NOT NULL;

-- Categorias do sistema, disponíveis para todos os usuários.
INSERT INTO categories (id, label, description, applies_to, owner_id)
VALUES (gen_random_uuid(), 'Salário', 'Remuneração do trabalho', 'ENTRADA', NULL),
       (gen_random_uuid(), 'Renda extra', 'Entradas ocasionais, como trabalhos avulsos e vendas', 'ENTRADA', NULL),
       (gen_random_uuid(), 'Moradia', 'Aluguel, condomínio e despesas da casa', 'SAIDA', NULL),
       (gen_random_uuid(), 'Alimentação', 'Mercado, feira e refeições', 'SAIDA', NULL),
       (gen_random_uuid(), 'Transporte', 'Combustível, transporte público e aplicativos', 'SAIDA', NULL),
       (gen_random_uuid(), 'Contas', 'Serviços e contas recorrentes, como energia, água e internet', 'SAIDA', NULL),
       (gen_random_uuid(), 'Saúde', 'Farmácia, consultas e planos de saúde', 'SAIDA', NULL),
       (gen_random_uuid(), 'Lazer', 'Passeios, cinema e atividades de lazer', 'SAIDA', NULL),
       (gen_random_uuid(), 'Outros', 'Despesas que não se encaixam nas demais categorias', 'SAIDA', NULL);
