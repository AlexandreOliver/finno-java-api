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
| `paidAt`      | `LocalDateTime`   | timestamp    | Data e hora local em que aconteceu, com minutos; não pode ser futura.  |
| `timeZone`    | `String`          | time_zone    | Fuso IANA de quem registrou, como `America/Sao_Paulo`.                  |
| `category`    | `Category`        | category_id  | Categoria da transação.                                                 |

## Regras e comportamento definido

- Receitas e despesas são representadas pela mesma entidade e diferenciadas por `type`.
- Os tipos definidos são `SAIDA` e `ENTRADA`.
- O valor não é negativo e é representado no domínio por `Money`, persistido em centavos.
- A movimentação pertence a uma [Account](./Account.md).
- `paidAt` representa uma transação executada e não pode estar no futuro: convertido para um instante no fuso `timeZone`, não pode passar do agora (com 5 minutos de folga). Veja a [ADR 0011](../decisions/0011-data-hora-local-com-fuso.md).
- O livro-razão deve conter apenas transações executadas; agendamento não está incluído nessa decisão.
- Desde a V7, a movimentação é gravada no [livro-razão](./Ledger.md): um cabeçalho em `movements` com uma linha na conta, positiva para receita e negativa para despesa ([ADR 0020](../decisions/0020-livro-razao.md)). Uma compra parcelada no cartão tem uma linha por parcela ([ADR 0025](../decisions/0025-cartao-de-credito-e-compras-parceladas.md)). Os atributos acima continuam sendo os da API.

## Consulta pela API

Receitas e despesas são listadas, junto com as transferências, em `GET /api/v1/movements`, com filtro `type=ENTRADA` ou `type=SAIDA` para ver só um tipo ([lista unificada](./Ledger.md#lista-unificada)). A antiga `GET /api/v1/transactions` foi removida ([ADR 0023](../decisions/0023-remocao-da-listagem-de-transacoes.md)); as regras de filtros, totais e paginação que ela seguia ([ADR 0012](../decisions/0012-listagem-paginada-de-movimentacoes.md)) valem para a lista unificada.

### Cadastro, edição e exclusão

- `POST /api/v1/transactions` cria uma movimentação e retorna `201 Created`.
- `PUT /api/v1/transactions/{id}` substitui os dados editáveis e retorna `200 OK`.
- `PUT /api/v1/transactions/category` recebe `transactionIds` (1 a 1000) e `categoryId` e troca só a categoria de todas, ou de nenhuma; retorna `204 No Content` ([ADR 0035](../decisions/0035-troca-de-categoria-em-lote.md)).
- `DELETE /api/v1/transactions/{id}` exclui permanentemente e retorna `204 No Content`.
- Todas as operações exigem autenticação JWT. A conta deve pertencer ao usuário autenticado; registros de outros usuários são tratados como inexistentes.
- O corpo de criação/edição recebe `description`, `type` (`ENTRADA` ou `SAIDA`), `amountCents` (inteiro positivo, em centavos; decimais respondem `400`), `paidAt` como data e hora local (`"2026-12-20T14:35"`), `timeZone` com o nome IANA do fuso (`"America/Sao_Paulo"`), `accountId`, `categoryId` e, opcionalmente, `installments`.
- A data e hora não podem estar no futuro no fuso informado. Segundos são descartados, e fusos fora da base IANA (como `-03:00`) respondem `400`. A resposta devolve `paidAt` e `timeZone` no mesmo formato, e `installments`.
- `installments` (1 a 48; ausente é 1) só passa de 1 em despesa num cartão de crédito, com pelo menos R$ 0,01 por parcela; senão, `400`. A parcela *k* (a partir de 0) fica na data da compra mais *k* meses, com o dia ajustado ao fim do mês quando preciso, e os centavos que sobram vão para a primeira. Só a data da compra não pode ser futura; as parcelas seguintes ficam nos meses seguintes e só contam nos totais e na lista quando o mês delas chega. Editar ou excluir vale para a compra inteira ([ADR 0025](../decisions/0025-cartao-de-credito-e-compras-parceladas.md)).
- A categoria deve ser do sistema ou do próprio usuário (`404` caso contrário) e do mesmo tipo da movimentação (`400` caso contrário). A API não cria categorias implicitamente; veja a [entidade Category](./Category.md) e a [ADR 0008](../decisions/0008-categorias-do-sistema-e-do-usuario.md).
- Criar, editar ou excluir uma movimentação atualiza o saldo da conta na mesma transação de banco: receitas somam e despesas subtraem. Na edição, o efeito anterior é revertido antes de aplicar os novos dados.
- Estas rotas só encontram receitas e despesas: o id de uma transferência responde `404` em `PUT` e `DELETE`.
- A exclusão é definitiva; não existe lixeira nem recuperação. O motivo e os trade-offs estão na [ADR 0006](../decisions/0006-exclusao-de-movimentacoes.md).

## Persistência e código

- Tabelas `movements` e `ledger_entries`: `backend/src/main/resources/db/migration/V7__ledger.sql` (a antiga `transactions`, da V5, ficou como `legacy_transactions`).
- Modelo de domínio: `backend/src/main/java/api/financas/domain/TransactionDomain.java`.
- Tipos de movimentação: `backend/src/main/java/api/financas/enums/TransactionType.java` (na API) e `MovementKind.java` (no livro-razão).
- Entidades JPA: `backend/src/main/java/api/financas/entity/MovementEntity.java` e `LedgerEntryEntity.java`.
- Busca paginada: `backend/src/main/java/api/financas/persistence/TransactionSearchImpl.java`.
- Serviço: `backend/src/main/java/api/financas/services/TransactionService.java`.
