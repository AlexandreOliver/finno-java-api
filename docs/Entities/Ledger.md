# Livro-razão: `Movement` e `LedgerEntry`

Desde a V7, receitas, despesas e transferências são gravadas num livro-razão: cada movimentação é um **cabeçalho** (`movements`) e o efeito dela no dinheiro são **linhas por conta** (`ledger_entries`), com sinal. A decisão, as alternativas e as consequências estão na [ADR 0020](../decisions/0020-livro-razao.md).

Para quem usa a API, receitas e despesas continuam sendo [Transaction](./Transaction.md) e transferências, [Transfer](./Transfer.md). A listagem das duas fica em `GET /api/v1/movements` ([lista unificada](#lista-unificada)).

## `Movement` (tabela `movements`)

| Atributo      | Tipo no domínio | Persistência   | Observações |
|---------------|-----------------|----------------|-------------|
| `id`          | `UUID`          | `uuid`         | O mesmo id que a API devolve em `/transactions` ou `/transfers`. |
| `owner`       | `User`          | `owner_id`     | Dono da movimentação. |
| `kind`        | `MovementKind`  | `varchar(20)`  | `ENTRADA`, `SAIDA`, `TRANSFERENCIA` ou `REEMBOLSO`. |
| `description` | `String?`       | `varchar(200)` | Obrigatória em receitas e despesas; opcional em transferências. |
| `category`    | `Category?`     | `category_id`  | Obrigatória em receitas e despesas; nula em transferências e reembolsos. |
| `amount`      | `Integer`       | `integer`      | Valor nominal, positivo, em centavos. |
| `occurredAt`  | `LocalDateTime` | `occurred_at`  | Data e hora local em que aconteceu ([ADR 0011](../decisions/0011-data-hora-local-com-fuso.md)). Na API, `paidAt` ou `executedAt`. |
| `timeZone`    | `String`        | `time_zone`    | Fuso IANA de quem registrou. |
| `loan`        | `Movement?`     | `loan_id`      | O empréstimo que esta devolução ou baixa abate ([ADR 0041](../decisions/0041-emprestimos-a-outras-pessoas.md)). |
| `counterparty` | `String?`      | `varchar(100)` | A outra pessoa, num empréstimo e nas devoluções e baixas dele. |
| `refundOf`    | `Movement?`     | `refund_of_id` | A compra que este reembolso devolve ([ADR 0042](../decisions/0042-reembolso-de-compras-no-cartao.md)). |
| `refundExpected` | `Integer?`   | `refund_expected` | Numa compra que aguarda reembolso, o total que deve ter voltado para a espera acabar. |
| `createdAt`   | `Instant`       | `created_at`   | Momento do registro; desempata a ordem das transferências. |

## `LedgerEntry` (tabela `ledger_entries`)

| Atributo     | Tipo no domínio | Persistência  | Observações |
|--------------|-----------------|---------------|-------------|
| `id`         | `UUID`          | `uuid`        | Interno; não aparece na API. |
| `movement`   | `Movement`      | `movement_id` | Cabeçalho da linha; excluir o cabeçalho exclui as linhas. |
| `account`    | `Account`       | `account_id`  | Conta cujo saldo a linha muda. |
| `amount`     | `Integer`       | `integer`     | Positivo entra na conta, negativo sai; nunca zero. |
| `refunded`   | `Integer`       | `integer`     | Quanto desta despesa já foi reembolsado; as somas de despesas o descontam. |
| `occurredAt` | `LocalDateTime` | `occurred_at` | Cópia da data local do cabeçalho, para somar por conta e período. |

## Linhas de cada tipo

| Movimentação | Linhas |
|---|---|
| Receita de R$ 50 na Conta | Conta `+5000` |
| Despesa de R$ 50 na Carteira | Carteira `-5000` |
| Transferência de R$ 150 da Conta para a Carteira | Conta `-15000`, Carteira `+15000` |
| Empréstimo de R$ 10 | Conta `-1000`, A receber `+1000` |
| Devolução de R$ 4 | A receber `-400`, Conta `+400` |
| Baixa de R$ 6 (despesa) | A receber `-600` |
| Reembolso de R$ 50 de uma compra no cartão | Conta ou cartão `+5000`; na linha da compra, `refunded` 5000 |

## Regras

- O saldo guardado de cada conta (`accounts.balance`) é sempre o saldo inicial mais a soma das suas linhas. Toda gravação aplica as linhas nos saldos, ou as desfaz antes de editar ou excluir, na mesma transação de banco e com as contas travadas na ordem do id (`LedgerPosting`).
- Tudo que é por conta sai das linhas: saldo, variação no mês, transferências recebidas e enviadas, saldo total ao longo do ano. No total, as duas linhas de uma transferência se anulam.
- Receitas, despesas e despesas por categoria saem dos cabeçalhos, sempre filtrando o tipo, nas consultas do `MovementRepository`.
- Uma transferência com categoria é uma recarga ([ADR 0043](../decisions/0043-tratamento-das-contas.md)): soma nas despesas, e não nas transferências, e aparece nos filtros `SAIDA` e `TRANSFERENCIA`. As linhas de contas fora do patrimônio não somam em receitas nem despesas.
- As rotas de transações só encontram cabeçalhos `ENTRADA` e `SAIDA`; as de transferências, só `TRANSFERENCIA`. O id de uma não funciona na outra (`404`).
- Uma conta com qualquer linha não pode ser excluída ([ADR 0015](../decisions/0015-edicao-e-exclusao-de-contas.md)); uma categoria usada por algum cabeçalho também não ([ADR 0008](../decisions/0008-categorias-do-sistema-e-do-usuario.md)).
- Não há restrição de uma linha por conta em cada movimentação: uma compra parcelada no cartão tem uma linha por parcela, cada uma no seu mês, e as linhas de meses futuros já entram no saldo guardado ([ADR 0025](../decisions/0025-cartao-de-credito-e-compras-parceladas.md)). O saldo mostrado pela API as desconta (`upcomingCents`).
- Os totais mensais (receitas, despesas e despesas por categoria) somam as linhas pela data de cada linha, e a lista unificada mostra um item por linha (a transferência, uma vez, pela linha de origem), nunca depois do fim do mês corrente de quem consulta (`timeZone`).

## Lista unificada

`GET /api/v1/movements` lista receitas, despesas e transferências numa só paginação, das mais recentes para as mais antigas, com empates desempatados pelo `id`. É a única listagem de movimentações da API ([ADR 0023](../decisions/0023-remocao-da-listagem-de-transacoes.md)). Todos os parâmetros são opcionais e se combinam com "e". Cada item traz `type`, `description`, `amountCents`, `occurredAt` e `timeZone`; receitas e despesas preenchem `accountId`, `accountLabel`, `accountType`, `categoryId` e `categoryLabel`, e transferências preenchem `sourceAccount*` e `targetAccount*`, com `null` nos campos do outro tipo. `counterparty` traz a pessoa de um empréstimo. Reembolsos preenchem só a conta. Numa despesa, `amountCents` é o valor cheio, `refundedCents` é a parte do item já reembolsada, e `purchaseRefundedCents` e `awaitingRefundCents` valem para a compra inteira.

| Parâmetro | Efeito |
|---|---|
| `from`, `to` | Datas `YYYY-MM-DD`, inclusivas, comparadas com a data local. Data inicial posterior à final responde `400`. |
| `type` | `ENTRADA`, `SAIDA`, `TRANSFERENCIA` ou `REEMBOLSO`. |
| `awaitingRefund` | `true` traz só as compras que aguardam reembolso. |
| `accountId` | Movimentações com linha nessa conta; numa transferência, origem ou destino. Pode ser repetido (`accountId=a&accountId=b`) para encontrar as de qualquer uma das contas ([ADR 0032](../decisions/0032-selecao-em-lote-e-filtro-de-varias-contas.md)). |
| `categoryId` | Só receitas, despesas e recargas dessa categoria; nunca as outras transferências. |
| `q` | Trecho da descrição, sem diferenciar maiúsculas de minúsculas, com `%` e `_` valendo como texto, até 200 caracteres; em transferências, também do nome da conta de origem ou de destino; nos empréstimos, também do nome da pessoa. |
| `timeZone` | Fuso IANA de quem consulta, para saber qual é o mês corrente. Ausente, vale o fuso mais adiantado, e no último dia do mês a lista já traz as parcelas do seguinte. |
| `page`, `size` | Página a partir de `0`; de `1` a `100` itens (padrão `50`). |

Valores fora desses limites, `type` desconhecido ou id que não é UUID respondem `400`. Conta ou categoria de outro usuário não geram erro: o resultado só vem vazio.

A resposta traz `items`, `page`, `size`, `totalElements`, `totalPages`, `revenueCents`, `expenseCents` (sem o reembolsado), `transfersCents` e `refundsCents`, todos do filtro inteiro. Transferências não entram em receitas nem em despesas. O motivo e as alternativas estão na [ADR 0021](../decisions/0021-saldo-por-conta-e-lista-unificada.md).

## Migração dos dados

A V7 copiou `transactions` e `transfers` para o livro-razão com os mesmos ids e conferiu cada saldo guardado contra o saldo inicial mais as linhas; se alguma conta não batesse, nada seria aplicado. As tabelas antigas ficaram como `legacy_transactions` e `legacy_transfers`, sem uso e sem chaves estrangeiras, até a V8 apagá-las, depois da conferência em [`docs/sql/conferir-legacy.sql`](../sql/conferir-legacy.sql) ([ADR 0024](../decisions/0024-remocao-das-tabelas-legacy.md)).

## Persistência e código

- Migração: `backend/src/main/resources/db/migration/V7__ledger.sql`.
- Entidades: `backend/src/main/java/api/financas/entity/MovementEntity.java` e `LedgerEntryEntity.java`; tipos em `enums/MovementKind.java`.
- Consultas: `MovementRepository`, `LedgerEntryRepository` e a busca de transações em `TransactionSearchImpl` (`backend/src/main/java/api/financas/persistence/`).
- Saldos: `backend/src/main/java/api/financas/services/LedgerPosting.java`.
- Lista unificada: `MovementController`, `MovementService` e `MovementSearchImpl`.
- Testes: `backend/src/test/java/api/financas/LedgerMigrationTest.java`, `MovementSearchIntegrationTest.java` e os testes dos serviços.
