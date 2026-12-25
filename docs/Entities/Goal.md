# Meta (`Goal`)

Um teto de gasto ou um mínimo de receita, de uma categoria ou do total, por mês ou por ano. A decisão está na [ADR 0027](../decisions/0027-metas-de-gasto-e-receita.md).

## Atributos

| Atributo   | Tipo no domínio   | Persistência  | Observações |
|------------|-------------------|---------------|-------------|
| `id`       | `UUID`            | `uuid`        | Gerado na persistência. |
| `owner`    | `User`            | `owner_id`    | Definido a partir do JWT. |
| `type`     | `TransactionType` | `kind`        | `SAIDA`: meta de gasto (teto); `ENTRADA`: meta de receita (mínimo). |
| `category` | `Category?`       | `category_id` | Do mesmo tipo; nula na meta do total. |
| `period`   | `GoalPeriod`      | `varchar(20)` | `MONTHLY` ou `YEARLY` (janeiro a dezembro). |
| `amount`   | `Money`           | `integer`     | Valor positivo em centavos; na API, `amountCents`. |

## Regras

- Uma meta por tipo, categoria (ou total) e período; repetir responde `409`.
- O progresso é calculado: lançado no período (cada parcela no mês dela), planejados pendentes no período e a situação (`WITHIN`, `AT_RISK`, `EXCEEDED` no gasto; `REACHED`, `ON_TRACK`, `BELOW` na receita).
- Mudar o valor muda também como os meses passados aparecem: não há histórico de valores.
- Categoria com meta não pode ser excluída (`409`).

## API

- `GET /api/v1/goals`, `POST /api/v1/goals`, `PUT /api/v1/goals/{id}` e `DELETE /api/v1/goals/{id}`. O corpo tem `type`, `categoryId` (nulo para o total), `period` e `amountCents`.
- `GET /api/v1/goals/progress?month=2026-12&timeZone=America/Sao_Paulo`: cada meta com `periodStart`, `periodEnd`, `realizedCents`, `pendingCents` e `status`. As mensais no mês; as anuais no ano dele.

## Persistência e código

- Migração: `backend/src/main/resources/db/migration/V12__goals.sql`.
- Entidade `GoalEntity`, regras em `services/GoalService.java` (os planejados pendentes vêm de `PlannedItemService.pendingAmounts`), rotas em `controllers/GoalController.java`.
- Testes: `GoalIntegrationTest`; no frontend, `src/features/goals/goals.test.tsx`.
