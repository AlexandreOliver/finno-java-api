# Análise financeira

A projeção dos próximos meses, o simulador de compras e os indicadores. A projeção e o simulador avaliam as [metas](../Entities/Goal.md) de cada mês ([ADR 0038](../decisions/0038-metas-no-lugar-dos-criterios.md)); os números do mês são os da [ADR 0028](../decisions/0028-criterios-projecao-e-simulacao.md), e a divisão entre disponível, reserva e investido, da [ADR 0037](../decisions/0037-saldo-disponivel-reserva-e-investido.md). Os meses sem renda seguem a [ADR 0039](../decisions/0039-meses-sem-renda.md).

## Projeção

Usada pelos gráficos do Planejamento ([ADR 0034](../decisions/0034-grafico-e-lista-mensal-no-planejamento.md)); a tela Análise financeira mostra só os indicadores.

`GET /api/v1/analysis/projection?from=YYYY-MM&months=12&timeZone=`: cada mês com `revenueCents`, `expenseCents`, `surplusCents`, `installmentsCents`, `endBalanceCents` (o patrimônio), `availableCents`, `reserveCents`, `investedCents`, `receivableCents` (o emprestado, que a previsão não supõe receber de volta; [ADR 0041](../decisions/0041-emprestimos-a-outras-pessoas.md)), `plannedSavingsCents`, `missingSavingsCents`, `hasIncome` (se o mês tem renda), `reserveUsedCents` (o que sai da reserva num mês sem renda) e `goals`. Cada meta traz `goalId` (nulo na poupança, que junta todas), `type`, `label` (a categoria, ou nulo), `period`, `actualCents`, `targetCents` e `met`.

## Simulador

`POST /api/v1/analysis/simulation?timeZone=`: corpo com `description`, `amountCents`, `cashAmountCents`, `accountId`, `categoryId`, `date` e `maxInstallments`. Nada é gravado. Devolve:

- `fromMonth` e `toMonth`: o período julgado, até o último mês com renda prevista. Sem nenhuma renda, só o mês atual.
- `hasIncome`: se há renda prevista no período. `noIncomeFrom`: o primeiro mês depois de `toMonth`, ou nulo.
- `shortage`: o mês e o valor do disponível negativo que já existiria sem a compra, ou nulo.
- `reserveCoversUntil`: até que mês, depois de `toMonth`, o disponível e a reserva cobrem as despesas sem a compra; nulo quando não cobrem nem o primeiro, ou quando não há meses depois.
- `recommendedInstallments`: a opção que não usa a reserva nem os investimentos e faz descumprir menos metas; no empate, a de menos parcelas. Nulo quando nenhuma cabe no disponível.
- `hasGoals`: se alguma meta foi avaliada, além da de reserva.
- `options`: para cada número de parcelas, a parcela, o último mês, o menor patrimônio, o menor disponível (`minAvailableCents`), se usa a reserva (`usesReserve`), quanto se guardaria a menos (`savingsCutCents`), as parcelas depois de `toMonth` (`installmentsWithoutIncome`), quanto delas não cabe no que sobra até lá (`uncoveredCents`), até quando a reserva cobre com a compra (`reserveCoversUntil`), quanto a mais sairia dela (`extraReserveCents`), as metas que a compra faz descumprir (`brokenGoals`, uma por mês, ou por ano nas anuais) e quantas já não seriam cumpridas sem ela (`alreadyBrokenGoals`).

A meta de reserva não conta em `brokenGoals` nem em `alreadyBrokenGoals`.

## Indicadores

`GET /api/v1/statistics?month=YYYY-MM&timeZone=` (mês opcional; padrão, o atual) devolve `averageMonthlyExpense6Cents` e `averageMonths6`, `averageMonthlyExpense12Cents` e `averageMonths12`, `averageMonthlyRevenue12Cents`, `averageSavingsRate12Percent` (nulo sem receitas), `yearToDateExpenseCents`, `previousYearExpenseCents`, `reserveCents`, `usesReserveAccounts` e `reserveMonths` (nulo sem gasto). As médias usam os meses completos antes do mês, só com o lançado ([ADR 0030](../decisions/0030-reserva-de-emergencia-e-metas-de-poupanca.md)).

Traz também ([ADR 0040](../decisions/0040-custo-fixo-e-custo-minimo.md)):

- `averageMonthlyFixedExpense12Cents` e `fixedExpenseRate12Percent` (nulo sem receitas): o custo fixo médio dos 12 meses anteriores e quanto ele é da receita média. Fixo é cada parcela e cada despesa lançada de um planejado mensal ou anual.
- `essentialCategories`, `averageMonthlyEssentialExpense6Cents` e `essentialReserveMonths` (nulo sem gasto nelas): quantas categorias o usuário marcou como essenciais, o gasto médio nelas nos 6 meses anteriores e quantos meses dele a reserva cobre.

## Código

- Cálculo em `services/AnalysisEngine.java` (sem banco) e `services/AnalysisService.java` (carrega os dados e escolhe a recomendação); rotas em `controllers/AnalysisController.java` e `controllers/StatisticsController.java`.
- A tabela `criteria` (V13) ficou no banco sem uso.
- Testes: `AnalysisEngineTest`, `AnalysisIntegrationTest`, `ReserveIntegrationTest`, `EssentialAndFixedCostIntegrationTest`; no frontend, `src/features/analysis/analysis.test.tsx`.
