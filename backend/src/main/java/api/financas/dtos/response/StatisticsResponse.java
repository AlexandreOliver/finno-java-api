package api.financas.dtos.response;

/**
 * Indicadores da análise financeira (ADR 0030), calculados em relação a um mês de referência. As
 * médias usam os meses completos antes dele, só com o lançado, e ignoram os meses antes da
 * primeira conta.
 *
 * @param month                          mês de referência, como "2026-12"
 * @param averageMonthlyExpense6Cents    gasto médio mensal dos 6 meses anteriores
 * @param averageMonths6                 quantos desses meses entraram na média
 * @param averageMonthlyExpense12Cents   gasto médio mensal dos 12 meses anteriores
 * @param averageMonths12                quantos desses meses entraram na média
 * @param averageMonthlyRevenue12Cents   receita média mensal dos 12 meses anteriores
 * @param averageSavingsRate12Percent    (receitas − despesas) / receitas nos 12 meses anteriores, em
 *                                       pontos percentuais inteiros; nulo sem receitas
 * @param yearToDateExpenseCents         gasto lançado no ano do mês de referência, até o fim dele
 * @param previousYearExpenseCents       gasto lançado no ano anterior inteiro
 * @param reserveCents                   saldo da reserva de emergência no fim do mês de referência
 *                                       (o patrimônio total, sem contas de reserva)
 * @param usesReserveAccounts            verdadeiro quando há contas marcadas como reserva
 * @param reserveMonths                  quantos meses do gasto médio de 6 meses a reserva cobre, com
 *                                       uma casa decimal; nulo sem gasto
 * @param averageMonthlyFixedExpense12Cents custo fixo médio mensal dos 12 meses anteriores: parcelas e
 *                                       despesas de planejados mensais ou anuais (ADR 0040)
 * @param fixedExpenseRate12Percent      custo fixo sobre a receita, nos mesmos meses, em pontos
 *                                       percentuais inteiros; nulo sem receitas
 * @param essentialCategories            quantas categorias o usuário marcou como essenciais (ADR 0040)
 * @param averageMonthlyEssentialExpense6Cents gasto médio mensal nelas, nos 6 meses anteriores
 * @param essentialReserveMonths         quantos meses desse gasto a reserva cobre, com uma casa
 *                                       decimal; nulo sem gasto nelas
 */
public record StatisticsResponse(
    String month,
    long averageMonthlyExpense6Cents,
    int averageMonths6,
    long averageMonthlyExpense12Cents,
    int averageMonths12,
    long averageMonthlyRevenue12Cents,
    Integer averageSavingsRate12Percent,
    long yearToDateExpenseCents,
    long previousYearExpenseCents,
    long reserveCents,
    boolean usesReserveAccounts,
    Double reserveMonths,
    long averageMonthlyFixedExpense12Cents,
    Integer fixedExpenseRate12Percent,
    int essentialCategories,
    long averageMonthlyEssentialExpense6Cents,
    Double essentialReserveMonths
) { }
