# Critério (`Criterion`)

Uma regra testada mês a mês pela projeção e pelo simulador de compras, de um tipo pronto, com parâmetros e um peso (obrigatório ou desejável). A decisão está na [ADR 0028](../decisions/0028-criterios-projecao-e-simulacao.md).

## Atributos

| Atributo   | Tipo no domínio | Persistência   | Observações |
|------------|-----------------|----------------|-------------|
| `id`       | `UUID`          | `uuid`         | Gerado na persistência. |
| `owner`    | `User`          | `owner_id`     | Definido a partir do JWT. |
| `kind`     | `CriterionKind` | `varchar(30)`  | `MIN_SURPLUS`, `MIN_RESERVE`, `CATEGORY_GOALS`, `TOTAL_SPENDING_GOALS`, `REVENUE_GOALS`, `MIN_SAVINGS_RATE`, `MAX_INSTALLMENT_LOAD` ou `CARD_INVOICE_CEILING`. |
| `required` | `boolean`       | `required`     | Obrigatório (descarta a opção que falha) ou desejável (só tira pontos). |
| `amount`   | `Long?`         | `amount_cents` | Sobra mínima, reserva em reais ou teto da fatura, em centavos. |
| `percent`  | `Integer?`      | `percent`      | Taxa de poupança ou peso das parcelas, de 1 a 100. |
| `months`   | `Integer?`      | `months`       | Reserva em meses do gasto médio, de 1 a 60. |
| `account`  | `Account?`      | `account_id`   | O cartão do teto da fatura; excluído junto com ele. |

## Regras

- Um critério de cada tipo; o teto da fatura, um por cartão (`409`).
- Cada tipo aceita só os seus parâmetros (`400`): a reserva usa valor **ou** meses; os critérios de meta não têm parâmetros.
- Editar muda o peso e os parâmetros, não o tipo nem o cartão.
- Os critérios de meta avaliam todas as metas do seu tipo que valem no mês ([metas](Goal.md)); as metas de poupança e de reserva não entram neles.
- A reserva mínima compara a reserva no fim de cada mês (o saldo das [contas da reserva](Account.md) com os planejados pendentes nelas, ou o patrimônio sem contas de reserva) com o valor ou com N × o gasto médio dos 6 meses anteriores àquele mês ([ADR 0030](../decisions/0030-reserva-de-emergencia-e-metas-de-poupanca.md), que mudou a regra da ADR 0028).
- Com contas de reserva, a reserva mínima conta também o que a previsão manda guardar nela ([ADR 0037](../decisions/0037-saldo-disponivel-reserva-e-investido.md)).

## Indicadores

`GET /api/v1/statistics?month=YYYY-MM&timeZone=` (mês opcional; padrão, o atual) devolve `averageMonthlyExpense6Cents` e `averageMonths6`, `averageMonthlyExpense12Cents` e `averageMonths12`, `averageMonthlyRevenue12Cents`, `averageSavingsRate12Percent` (nulo sem receitas), `last12MonthsExpenseCents`, `yearToDateExpenseCents`, `previousYearExpenseCents`, `reserveCents`, `usesReserveAccounts` e `reserveMonths` (nulo sem gasto). As médias usam os meses completos antes do mês, só com o lançado ([ADR 0030](../decisions/0030-reserva-de-emergencia-e-metas-de-poupanca.md)).

## API

- `GET /api/v1/criteria`: os critérios, na ordem de criação, com `accountLabel` no teto da fatura.
- `POST /api/v1/criteria` (`201`): `kind`, `required`, `amountCents`, `percent`, `months`, `accountId`.
- `PUT /api/v1/criteria/{id}`: os mesmos campos; `kind` e `accountId` precisam ser iguais.
- `DELETE /api/v1/criteria/{id}` (`204`).
- `GET /api/v1/analysis/projection?from=YYYY-MM&months=12&timeZone=`: cada mês com `revenueCents`, `expenseCents`, `surplusCents`, `installmentsCents`, `endBalanceCents` (o patrimônio), `availableCents`, `reserveCents`, `investedCents`, `plannedSavingsCents`, `missingSavingsCents` e `checks` (cada critério com `passed` e itens com `label`, `actualCents`, `limitCents`).
- `POST /api/v1/analysis/simulation?timeZone=`: corpo com `description`, `amountCents`, `cashAmountCents`, `accountId`, `categoryId`, `date` e `maxInstallments`. Devolve `recommendedInstallments` e, para cada número de parcelas, a parcela, o último mês, o menor patrimônio, o menor disponível (`minAvailableCents`), se só cabe usando a reserva (`usesReserve`), quanto se guardaria a menos (`savingsCutCents`), se cumpre os obrigatórios e as falhas novas.

## Persistência e código

- Migração: `backend/src/main/resources/db/migration/V13__criteria.sql`.
- Entidade `CriterionEntity`; regras em `services/CriterionService.java`; cálculo em `services/AnalysisEngine.java` (sem banco) e `services/AnalysisService.java` (carrega os dados); rotas em `controllers/CriterionController.java`, `controllers/AnalysisController.java` e `controllers/StatisticsController.java`.
- O perfil `demo` cria seis critérios de exemplo.
- Testes: `AnalysisEngineTest`, `AnalysisIntegrationTest`, `ReserveIntegrationTest`; no frontend, `src/features/analysis/analysis.test.tsx`.
