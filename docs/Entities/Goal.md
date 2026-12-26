# Meta (`Goal`)

Um teto de gasto ou um mínimo de receita, de uma categoria ou do total, por mês ou por ano, com vigência ([ADR 0027](../decisions/0027-metas-de-gasto-e-receita.md)); ou uma meta de poupança (quanto guardar por mês) ou de reserva de emergência (quanto ter guardado), da [ADR 0030](../decisions/0030-reserva-de-emergencia-e-metas-de-poupanca.md).

## Atributos

| Atributo   | Tipo no domínio   | Persistência  | Observações |
|------------|-------------------|---------------|-------------|
| `id`       | `UUID`            | `uuid`        | Gerado na persistência. |
| `owner`    | `User`            | `owner_id`    | Definido a partir do JWT. |
| `type`     | `GoalKind`        | `kind`        | `SAIDA`: meta de gasto (teto); `ENTRADA`: meta de receita (mínimo); `SAVINGS`: poupança (mínimo guardado no mês); `EMERGENCY_RESERVE`: reserva de emergência (mínimo de saldo na reserva). |
| `category` | `Category?`       | `category_id` | Do mesmo tipo; nula na meta do total. Na poupança, uma categoria de receita (a base do percentual); sempre nula na reserva. |
| `period`   | `GoalPeriod`      | `varchar(20)` | `MONTHLY` ou `YEARLY` (janeiro a dezembro). |
| `amount`   | `Money?`          | `integer`     | Valor positivo em centavos; na API, `amountCents`. Obrigatório no gasto e na receita; na poupança e na reserva, é o valor **ou** o parâmetro abaixo. |
| `percent`  | `Integer?`        | `percent`     | Poupança: percentual das receitas da base, de 1 a 100. |
| `months`   | `Integer?`        | `months`      | Reserva: meses do gasto médio, de 1 a 24. |
| `startsOn` | `LocalDate`       | `starts_on`   | Primeiro dia do primeiro mês (ou ano) em que vale; na API, `"2026-12"`. |
| `endsOn`   | `LocalDate?`      | `ends_on`     | Primeiro dia do último mês (ou ano) em que vale; nulo quando não tem fim. |

## Regras

- Vale de `startsOn` a `endsOn`. Duas vigências da mesma meta (tipo, categoria e período) não se sobrepõem; criar uma igual num mês em que já existe responde `409`.
- Criar vale a partir do mês ou só nele. Mudar o valor vale só no mês ou dele em diante, e divide a vigência. Tirar vale só do mês, a partir dele ou de vez.
- O progresso é calculado: lançado no período (cada parcela no mês dela), planejados pendentes no período e a situação (`WITHIN`, `AT_RISK`, `EXCEEDED` no gasto; `REACHED`, `ON_TRACK`, `BELOW` na receita).
- Cada período é comparado com o valor que valia nele.
- Categoria com meta não pode ser excluída (`409`).
- A projeção e o simulador avaliam as metas de cada mês, e a recomendação é a opção que descumpre menos metas ([análise financeira](../flows/financial-analysis.md), [ADR 0038](../decisions/0038-metas-no-lugar-dos-criterios.md)).

### Poupança e reserva de emergência

- O alvo da poupança também define a economia do calendário de limite diário ([ADR 0036](../decisions/0036-calendario-de-limite-diario.md)).
- Com a reserva completa, as transferências para investimentos fora do disponível também contam como guardado, e o progresso traz `reserveComplete`. Receitas que caem direto na reserva ou nesses investimentos não entram na base do percentual ([ADR 0037](../decisions/0037-saldo-disponivel-reserva-e-investido.md)).
- Ambas são só mensais e são mínimos (`REACHED`, `ON_TRACK`, `BELOW`).
- **Poupança:** o alvo é o valor ou `percent` × as receitas do mês na base (todas, ou a categoria escolhida; lançadas e planejadas pendentes), arredondado para cima. O realizado são as transferências do mês para as contas da [reserva](Account.md), menos as que saíram delas. Rendimentos não contam. Sem contas de reserva, o realizado é a sobra do mês (receitas − despesas), e os planejados pendentes são o pendente.
- **Reserva:** o alvo é o valor ou `months` × o gasto médio dos 6 meses anteriores (meses encerrados só com o lançado, sem os meses antes da primeira conta). O realizado é o saldo das contas da reserva no fim do mês, com os planejados pendentes nelas como pendente; sem contas de reserva, o patrimônio total. Uma por mês (`409`).
- A reserva traz `estimatedCompletion`: o mês em que o alvo seria alcançado no crescimento médio mensal dos meses anteriores (até 6); nula sem crescimento ou com a meta já cumprida.

## API

- `GET /api/v1/goals?month=2026-12`: as metas que valem no mês (as anuais, no ano dele), com `startsOn` e `endsOn`.
- `POST /api/v1/goals`: `type`, `categoryId` (nulo para o total), `period`, `amountCents`, `percent`, `months`, `month` e `onlyThisPeriod` (opcional). Parâmetros que não cabem no tipo respondem `400`.
- `PUT /api/v1/goals/{id}`: `amountCents`, `percent`, `months`, `month` e `scope` (`ONLY_THIS` ou `FROM_THIS`). Na poupança e na reserva, pode trocar o valor pelo percentual ou pelos meses, e vice-versa.
- `DELETE /api/v1/goals/{id}?month=2026-12&scope=ONLY_THIS`: tira só do mês; `FROM_THIS` encerra a partir dele; sem `scope`, ou `ALL`, exclui de vez.
- `GET /api/v1/goals/progress?month=2026-12&timeZone=America/Sao_Paulo`: cada meta com `targetCents` (o alvo calculado), `baseCents` (a receita da base na poupança, o gasto médio na reserva), `periodStart`, `periodEnd`, `realizedCents`, `pendingCents`, `status`, `usesReserveAccounts` e `estimatedCompletion`. As mensais no mês; as anuais no ano dele.

## Persistência e código

- Migrações: `backend/src/main/resources/db/migration/V12__goals.sql` e `V15__savings_goals.sql` (tipos novos, valor opcional, `percent` e `months`).
- Entidade `GoalEntity`, regras em `services/GoalService.java` (os planejados pendentes vêm de `PlannedItemService.pendingAmounts`), rotas em `controllers/GoalController.java`.
- Testes: `GoalIntegrationTest`, `ReserveIntegrationTest`; no frontend, `src/features/goals/goals.test.tsx`.
