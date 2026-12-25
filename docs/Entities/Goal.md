# Meta (`Goal`)

Um teto de gasto ou um mínimo de receita, de uma categoria ou do total, por mês ou por ano, com vigência. A decisão está na [ADR 0027](../decisions/0027-metas-de-gasto-e-receita.md).

## Atributos

| Atributo   | Tipo no domínio   | Persistência  | Observações |
|------------|-------------------|---------------|-------------|
| `id`       | `UUID`            | `uuid`        | Gerado na persistência. |
| `owner`    | `User`            | `owner_id`    | Definido a partir do JWT. |
| `type`     | `TransactionType` | `kind`        | `SAIDA`: meta de gasto (teto); `ENTRADA`: meta de receita (mínimo). |
| `category` | `Category?`       | `category_id` | Do mesmo tipo; nula na meta do total. |
| `period`   | `GoalPeriod`      | `varchar(20)` | `MONTHLY` ou `YEARLY` (janeiro a dezembro). |
| `amount`   | `Money`           | `integer`     | Valor positivo em centavos; na API, `amountCents`. |
| `startsOn` | `LocalDate`       | `starts_on`   | Primeiro dia do primeiro mês (ou ano) em que vale; na API, `"2026-12"`. |
| `endsOn`   | `LocalDate?`      | `ends_on`     | Primeiro dia do último mês (ou ano) em que vale; nulo quando não tem fim. |

## Regras

- Vale de `startsOn` a `endsOn`. Duas vigências da mesma meta (tipo, categoria e período) não se sobrepõem; criar uma igual num mês em que já existe responde `409`.
- Criar vale a partir do mês ou só nele. Mudar o valor vale só no mês ou dele em diante, e divide a vigência. Tirar vale só do mês, a partir dele ou de vez.
- O progresso é calculado: lançado no período (cada parcela no mês dela), planejados pendentes no período e a situação (`WITHIN`, `AT_RISK`, `EXCEEDED` no gasto; `REACHED`, `ON_TRACK`, `BELOW` na receita).
- Cada período é comparado com o valor que valia nele.
- Categoria com meta não pode ser excluída (`409`).

## API

- `GET /api/v1/goals?month=2026-12`: as metas que valem no mês (as anuais, no ano dele), com `startsOn` e `endsOn`.
- `POST /api/v1/goals`: `type`, `categoryId` (nulo para o total), `period`, `amountCents`, `month` e `onlyThisPeriod` (opcional).
- `PUT /api/v1/goals/{id}`: `amountCents`, `month` e `scope` (`ONLY_THIS` ou `FROM_THIS`).
- `DELETE /api/v1/goals/{id}?month=2026-12&scope=ONLY_THIS`: tira só do mês; `FROM_THIS` encerra a partir dele; sem `scope`, ou `ALL`, exclui de vez.
- `GET /api/v1/goals/progress?month=2026-12&timeZone=America/Sao_Paulo`: cada meta com `periodStart`, `periodEnd`, `realizedCents`, `pendingCents` e `status`. As mensais no mês; as anuais no ano dele.

## Persistência e código

- Migração: `backend/src/main/resources/db/migration/V12__goals.sql`.
- Entidade `GoalEntity`, regras em `services/GoalService.java` (os planejados pendentes vêm de `PlannedItemService.pendingAmounts`), rotas em `controllers/GoalController.java`.
- Testes: `GoalIntegrationTest`; no frontend, `src/features/goals/goals.test.tsx`.
