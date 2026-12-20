# Entidade `Transaction`

Representa uma movimentação financeira executada.

## Atributos

| Atributo      | Tipo no domínio   | Persistência | Observações                                                             |
|---------------|-------------------|--------------|-------------------------------------------------------------------------|
| `id`          | `UUID`            | uuid         | Identificador da movimentação.                                          |
| `description` | `String`          | varchar(200) | Descrição da movimentação.                                              |
| `type`        | `TypeTransaction` | varchar      | `SAIDA` para despesa ou `ENTRADA` para receita.                         |
| `amount`      | `Money`           | Integer      | Valor encapsulado pelo value object `Money`.                            |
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
inclui a conta e a categoria, e o valor é convertido de centavos para reais.

## Persistência e código

- Tabela `transactions`: `backend/src/main/resources/db/migration/V4__create_transactions_table.sql`
- Modelo de domínio: `backend/src/main/java/api/financas/domain/TransactionDomain.java`.
- Tipos de movimentação: `backend/src/main/java/api/financas/enums/TransactionType.java`.
- Entidade JPA: `backend/src/main/java/api/financas/entity/TransactionEntity.java`
