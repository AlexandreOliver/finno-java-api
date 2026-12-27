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
- Cada usuário pode marcar categorias de despesa, do sistema ou suas, como **essenciais** ([ADR 0040](../decisions/0040-custo-fixo-e-custo-minimo.md)). A escolha é só dele, fica em `essential_categories` e entra no custo mínimo mensal da [análise financeira](../flows/financial-analysis.md).

## API

Todas as rotas exigem autenticação JWT.

- `GET /api/v1/categories` lista as categorias do sistema e as do usuário, ordenadas por tipo e nome. Cada item traz `id`, `label`, `description`, `appliesTo`, `custom` (`true` quando é do usuário) e `essential` (`true` quando ele a marcou como essencial).
- `POST /api/v1/categories` recebe `label`, `description` e `appliesTo` e responde `201` com a categoria criada. Responde `400` para nome ou descrição inválidos e `409` para nome repetido.
- `PUT /api/v1/categories/{id}/essential` recebe `essential` (`true` ou `false`) e responde a categoria. Responde `404` se ela não existe ou é de outro usuário e `400` se é de receita.
- `DELETE /api/v1/categories/{id}` responde `204`. Responde `404` se a categoria não existe ou é de outro usuário, `403` se é do sistema e `409` se está em uso.
- `GET /api/v1/statistics/categories?year=&type=&timeZone=` responde `year`, `type`, `currentMonth`, `firstMonth` e `categories`, com `categoryId`, `categoryLabel` e `months`: 24 valores mensais em centavos positivos, de janeiro do ano anterior a dezembro do ano pedido. `type` é `SAIDA` por padrão; ano fora de 2000 a 2100 ou fuso inválido respondem `400` ([ADR 0031](../decisions/0031-tela-de-categorias-com-analise.md)).

## No frontend

- A tela **Categorias** ([ADR 0031](../decisions/0031-tela-de-categorias-com-analise.md)) alterna Despesas | Receitas e Mês | Ano. Mostra o ranking das categorias do tipo no período, com a diferença para a média dos 6 meses anteriores (ou para o ano anterior), em vezes acima de 100% ([ADR 0033](../decisions/0033-variacoes-altas-em-vezes.md)), e o detalhe da categoria escolhida: colunas mês a mês, médias de 6 e 12 meses, totais do ano e do anterior, a meta mensal e os maiores lançamentos, com atalho para Transações filtradas.
- As médias usam só meses completos e a partir da primeira conta; o cálculo fica em `model/categoryStatistics.ts`.
- As padrão têm a marca "Padrão" e não podem ser excluídas; as do usuário têm o botão de excluir na categoria escolhida, com confirmação.
- Na categoria de despesa escolhida, a caixa "Essencial" a inclui no custo mínimo; o ranking mostra "essencial" nas marcadas.
- O botão "Nova categoria" abre o formulário no painel lateral. Ele cria uma categoria com tipo (despesa ou receita), nome e descrição, que normaliza e valida como a API (pelo menos 2 caracteres em cada campo) antes de enviar.
- Depois de criar ou excluir, a lista é recarregada, e a categoria nova já aparece no formulário e nos filtros de transações. O formulário de transações tem o atalho "Não achou a categoria? Crie uma nova", que abre a seção.
- As recusas da API (`409` e `403`) chegam sem mensagem, então o texto vem de `categoriesApi.ts` ([ADR 0016](../decisions/0016-frontend-ligado-a-api.md)).
- Código: `frontend/src/features/categories/` (cliente HTTP, cálculo das médias, página, ranking, detalhe e formulário).

## Persistência e código

- Tabela: `categories`, criada em `backend/src/main/resources/db/migration/V4__categories.sql`, que também insere as categorias do sistema.
- Tabela `essential_categories`, criada em `V17__essential_categories.sql`: as marcas de cada usuário.
- Índices únicos parciais: `uq_categories_system_label` (entre as do sistema) e `uq_categories_owner_label` (entre as de cada usuário).
- Modelo de domínio: `backend/src/main/java/api/financas/domain/CategoryDomain.java`.
- Entidade JPA: `backend/src/main/java/api/financas/entity/CategoryEntity.java`.
- Serviço: `backend/src/main/java/api/financas/services/CategoryService.java`.
- Controller: `backend/src/main/java/api/financas/controllers/CategoryController.java`.
- Estatísticas: `backend/src/main/java/api/financas/services/CategoryStatisticsService.java`, servidas por `StatisticsController`.
- Testes: `backend/src/test/java/api/financas/CategoryServiceTest.java`, `EssentialAndFixedCostIntegrationTest.java` e `CategoryStatisticsIntegrationTest.java`.
