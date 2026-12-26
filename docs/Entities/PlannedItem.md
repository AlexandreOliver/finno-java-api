# Planejado (`PlannedItem`)

Uma receita ou despesa que se espera que aconteça: salário, aluguel, assinatura, IPVA, uma compra futura. Não muda saldo nenhum até ser lançada. A decisão está na [ADR 0026](../decisions/0026-receitas-e-despesas-planejadas.md).

## Atributos

| Atributo       | Tipo no domínio    | Persistência   | Observações |
|----------------|--------------------|----------------|-------------|
| `id`           | `UUID`             | `uuid`         | Gerado na persistência. |
| `owner`        | `User`             | `owner_id`     | Definido a partir do JWT. |
| `type`         | `TransactionType`  | `kind`         | `ENTRADA` ou `SAIDA`. |
| `description`  | `String`           | `varchar(200)` | Normalizada (sem espaços repetidos). |
| `amount`       | `Money`            | `integer`      | Valor previsto, positivo, em centavos; numa compra parcelada, o total. Na API, `amountCents`. |
| `account`      | `Account`          | `account_id`   | Conta do usuário. |
| `category`     | `Category`         | `category_id`  | Do sistema ou do usuário, do mesmo tipo. |
| `frequency`    | `PlannedFrequency` | `varchar(20)`  | `ONCE`, `MONTHLY` ou `YEARLY`. |
| `startsOn`     | `LocalDate`        | `date`         | Data da única ocorrência, ou da primeira; dá o dia (e o mês, se anual). |
| `endsOn`       | `LocalDate?`       | `date`         | Última data possível; só nas que se repetem. |
| `installments` | `int`              | `integer`      | Parcelas de uma despesa de uma vez no cartão (1 a 48); 1 nos demais. |
| `includePast`  | `boolean`          | `include_past` | Se as ocorrências entre `startsOn` e o dia do cadastro aparecem (lançamento retroativo); falso conta só a partir do cadastro. Padrão verdadeiro. |

As ocorrências são calculadas. `planned_occurrences` guarda só as lançadas (com `movement_id`) e as puladas, uma por planejado e data.

## Regras

- Mensal: todo mês no dia de `startsOn`, ou no último dia de meses mais curtos. Anual: no dia e no mês de `startsOn`.
- As ocorrências começam em `startsOn`; com `includePast` falso, só a partir do dia do cadastro. Uma pendente com data anterior a hoje é atrasada (`overdue`).
- Lançar cria uma receita ou despesa comum com os dados enviados, que podem diferir do previsto; o tipo deve ser o do planejado. Excluir o lançamento devolve a ocorrência para pendente.
- Editar muda as pendentes; puladas que deixam de existir são esquecidas, lançadas continuam. Excluir o planejado mantém os lançamentos.
- As despesas planejadas do mês, pendentes ou lançadas, são separadas da receita antes do limite diário do calendário ([ADR 0036](../decisions/0036-calendario-de-limite-diario.md)).
- Conta ou categoria usada por um planejado não pode ser excluída (`409`).

## API

- `GET /api/v1/planned-items`, `POST /api/v1/planned-items`, `PUT /api/v1/planned-items/{id}` e `DELETE /api/v1/planned-items/{id}`: os planejados. O corpo tem `description`, `type`, `amountCents`, `accountId`, `categoryId`, `frequency`, `startsOn`, `endsOn` (opcional), `installments` (opcional) e `includePast` (opcional, padrão `true`).
- `GET /api/v1/planned-items/occurrences?from=2026-12&to=2027-02&timeZone=America/Sao_Paulo`: ocorrências de todos os planejados entre os meses, inclusive (até 24 meses), em ordem de data, com `status` (`PENDING`, `REALIZED` ou `SKIPPED`), `overdue`, `movementId` e `realizedAmountCents`.
- `POST /api/v1/planned-items/{id}/occurrences/{dueOn}/realize`: lança a ocorrência; o corpo é o de `POST /api/v1/transactions`. Responde `409` se já foi lançada ou pulada e `404` se o planejado não tem ocorrência nessa data.
- `POST /api/v1/planned-items/{id}/occurrences/{dueOn}/skip?timeZone=`: pula. `DELETE /api/v1/planned-items/{id}/occurrences/{dueOn}`: desfaz o pulo (`409` se foi lançada).

## Persistência e código

- Migrações: `V10__planned_items.sql` e `V11__planned_items_include_past.sql`, em `backend/src/main/resources/db/migration/`.
- Entidades: `PlannedItemEntity` e `PlannedOccurrenceEntity`; datas em `services/PlannedSchedule.java`; regras em `services/PlannedItemService.java`; rotas em `controllers/PlannedItemController.java`.
- Testes: `PlannedItemIntegrationTest` e `services/PlannedScheduleTest`; no frontend, `src/features/planning/planning.test.tsx`.
