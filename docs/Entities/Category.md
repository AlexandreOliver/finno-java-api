# Entidade `Category`

Classifica movimentações financeiras. Toda [Transaction](./Transaction.md) tem uma categoria obrigatória. Uma categoria é **do sistema** (sem dono, visível para todos) ou **do usuário** (só ele a vê). A decisão está na [ADR 0008](../decisions/0008-categorias-do-sistema-e-do-usuario.md).

## Atributos

| Atributo    | Tipo no domínio   | Persistência                | Observações                                                       |
|-------------|-------------------|-----------------------------|-------------------------------------------------------------------|
| `id`        | `UUID`            | `uuid`                      | Identificador gerado na persistência.                             |
| `label`     | `String`          | `varchar(50)`               | Obrigatório; de 2 a 50 caracteres depois de normalizado.          |
| `description` | `String`        | `varchar(200)`              | Obrigatória; de 2 a 200 caracteres. Explica o que a categoria abrange. |
| `appliesTo` | `TransactionType` | `applies_to varchar(20)`    | `ENTRADA` ou `SAIDA`: tipo de movimentação em que pode ser usada. |
| `owner`     | `User`            | `owner_id uuid`, opcional   | Nulo nas categorias do sistema.                                   |

## Regras

- Nome e descrição são normalizados: sem espaços nas pontas e sem espaços repetidos. Só o nome precisa ser único.
- O nome não pode repetir, sem diferenciar maiúsculas, o de uma categoria do sistema nem o de outra do mesmo usuário (`409`). Usuários diferentes podem repetir nomes entre si.
- Uma movimentação só aceita categoria do sistema ou do próprio usuário, e do mesmo tipo (`appliesTo`) que ela.
- Só categorias do usuário, sem movimentações e sem planejados ([ADR 0026](../decisions/0026-receitas-e-despesas-planejadas.md)) e sem metas ([ADR 0027](../decisions/0027-metas-de-gasto-e-receita.md)) podem ser excluídas. Não há edição.
- Categorias do sistema são criadas pela migração `V8`: Salário e Renda extra (receitas); Moradia, Alimentação, Transporte, Contas, Saúde, Lazer e Outros (despesas).

## API

Todas as rotas exigem autenticação JWT.

- `GET /api/v1/categories` lista as categorias do sistema e as do usuário, ordenadas por tipo e nome. Cada item traz `id`, `label`, `description`, `appliesTo` e `custom` (`true` quando é do usuário).
- `POST /api/v1/categories` recebe `label`, `description` e `appliesTo` e responde `201` com a categoria criada. Responde `400` para nome ou descrição inválidos e `409` para nome repetido.
- `DELETE /api/v1/categories/{id}` responde `204`. Responde `404` se a categoria não existe ou é de outro usuário, `403` se é do sistema e `409` se está em uso.

## No frontend

- A seção **Categorias** lista as categorias em dois grupos, despesas e receitas, com a cor de cada uma. As padrão têm a marca "Padrão" e não podem ser excluídas; as do usuário têm o botão de excluir, com confirmação.
- O formulário cria uma categoria com tipo (despesa ou receita), nome e descrição, que normaliza e valida como a API (pelo menos 2 caracteres em cada campo) antes de enviar.
- Depois de criar ou excluir, a lista é recarregada, e a categoria nova já aparece no formulário e nos filtros de transações. O formulário de transações tem o atalho "Não achou a categoria? Crie uma nova", que abre a seção.
- As recusas da API (`409` e `403`) chegam sem mensagem, então o texto vem de `categoriesApi.ts` ([ADR 0016](../decisions/0016-frontend-ligado-a-api.md)).
- Código: `frontend/src/features/categories/` (cliente HTTP, página e formulário).

## Persistência e código

- Tabela: `categories`, criada em `backend/src/main/resources/db/migration/V4__categories.sql`, que também insere as categorias do sistema.
- Índices únicos parciais: `uq_categories_system_label` (entre as do sistema) e `uq_categories_owner_label` (entre as de cada usuário).
- Modelo de domínio: `backend/src/main/java/api/financas/domain/CategoryDomain.java`.
- Entidade JPA: `backend/src/main/java/api/financas/entity/CategoryEntity.java`.
- Serviço: `backend/src/main/java/api/financas/services/CategoryService.java`.
- Controller: `backend/src/main/java/api/financas/controllers/CategoryController.java`.
- Testes: `backend/src/test/java/api/financas/CategoryServiceTest.java`.
