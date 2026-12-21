# Entidade `Transaction`

Representa uma movimentação financeira executada.

## Atributos

| Atributo      | Tipo no domínio   | Persistência | Observações                                                             |
|---------------|-------------------|--------------|-------------------------------------------------------------------------|
| `id`          | `UUID`            | uuid         | Identificador da movimentação.                                          |
| `description` | `String`          | varchar(200) | Descrição da movimentação.                                              |
| `type`        | `TypeTransaction` | varchar      | `SAIDA` para despesa ou `ENTRADA` para receita.                         |
| `amount`      | `Money`           | Integer      | Valor em centavos, encapsulado por `Money`; na API, `amountCents`.      |
| `accountId`   | `UUID`            | account_id   | Conta à qual a movimentação está associada.                             |
| `paidAt`      | `Instant`         | timestamp    | Data da execução no formato `YYYY-MM-DDTHH:MM:SS`; não pode ser futura. |
| `category`    | `Category`        | category_id  | Categoria da transação.                                                 |

## Regras e comportamento definido

- Receitas e despesas são representadas pela mesma entidade e diferenciadas por `type`.
- Os tipos definidos são `SAIDA` e `ENTRADA`.
- O valor não é negativo e é representado no domínio por `Money`, persistido em centavos.
- A movimentação pertence a uma [Account](./Account.md).
- `paidAt` representa uma transação executada e não pode estar no futuro.
- A tabela `transactions` deve conter apenas transações executadas; agendamento não está incluído nessa decisão.

## Consulta pela API

`GET /api/v1/transactions` lista as movimentações das contas pertencentes ao
usuário autenticado. Os parâmetros opcionais `from` e `to` usam `YYYY-MM-DD`;
quando informados, ambos os dias são inclusivos no fuso `America/Sao_Paulo`.
Uma data inicial posterior à final resulta em `400 Bad Request`. A resposta
inclui a conta e a categoria, e o valor vem em centavos inteiros (`amountCents`).

### Cadastro, edição e exclusão

- `POST /api/v1/transactions` cria uma movimentação e retorna `201 Created`.
- `PUT /api/v1/transactions/{id}` substitui os dados editáveis e retorna `200 OK`.
- `DELETE /api/v1/transactions/{id}` exclui permanentemente e retorna `204 No Content`.
- As três operações exigem autenticação JWT. A conta deve pertencer ao usuário autenticado; registros de outros usuários são tratados como inexistentes.
- O corpo de criação/edição recebe `description`, `type` (`ENTRADA` ou `SAIDA`), `amountCents` (inteiro positivo, em centavos; decimais respondem `400`), `paidAt` como data `YYYY-MM-DD`, `accountId` e `categoryId`.
- A data não pode estar no futuro. A API grava a data no início do dia em `America/Sao_Paulo`.
- A categoria deve ser do sistema ou do próprio usuário (`404` caso contrário) e do mesmo tipo da movimentação (`400` caso contrário). A API não cria categorias implicitamente; veja a [entidade Category](./Category.md) e a [ADR 0008](../decisions/0008-categorias-do-sistema-e-do-usuario.md).
- Criar, editar ou excluir uma movimentação atualiza o saldo da conta na mesma transação de banco: receitas somam e despesas subtraem. Na edição, o efeito anterior é revertido antes de aplicar os novos dados.
- A exclusão é definitiva; não existe lixeira nem recuperação. O motivo e os trade-offs estão na [ADR 0006](../decisions/0006-exclusao-de-movimentacoes.md).

## Persistência e código

- Tabela `transactions`: `backend/src/main/resources/db/migration/V4__create_transactions_table.sql`
- Modelo de domínio: `backend/src/main/java/api/financas/domain/TransactionDomain.java`.
- Tipos de movimentação: `backend/src/main/java/api/financas/enums/TransactionType.java`.
- Entidade JPA: `backend/src/main/java/api/financas/entity/TransactionEntity.java`
- Serviço: `backend/src/main/java/api/financas/services/TransactionService.java`.
