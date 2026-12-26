package api.financas.dtos.response;

import api.financas.enums.GoalKind;
import api.financas.enums.GoalPeriod;

import java.util.List;
import java.util.UUID;

/**
 * Resultado da simulação de uma compra (ADR 0028): cada número de parcelas, avaliado nos meses de
 * {@code fromMonth} a {@code toMonth}, e a opção recomendada (nula quando todas só cabem
 * usando a reserva ou os investimentos, ADR 0038).
 *
 * @param toMonth      o último mês julgado: o último com renda prevista, ou o atual sem nenhuma (ADR 0039)
 * @param hasIncome    se algum mês do período tem renda prevista
 * @param noIncomeFrom o primeiro mês depois de {@code toMonth}, sem renda prevista; nulo quando não há
 * @param shortage     o maior saldo negativo do disponível que já existiria sem a compra, nos meses julgados
 * @param reserveCoversUntil até que mês, depois de {@code toMonth}, a reserva cobre as despesas sem a compra;
 *                     nulo quando não cobre o primeiro, ou quando todos os meses têm renda
 * @param hasGoals se alguma meta foi avaliada; sem metas, a recomendação só olha o disponível
 */
public record SimulationResponse(String fromMonth, String toMonth, Integer recommendedInstallments, boolean hasGoals,
                                 boolean hasIncome, String noIncomeFrom, Shortage shortage,
                                 String reserveCoversUntil, List<Option> options) {

  public record Shortage(String month, long cents) { }

  /**
   * Uma opção. {@code brokenGoals} são as metas que deixam de ser cumpridas por causa da compra, uma
   * por mês (numa meta anual, uma por ano). As que já não seriam cumpridas sem ela são contadas em
   * {@code alreadyBrokenGoals} e não pesam na recomendação.
   *
   * @param minAvailableCents o menor disponível no fim de um mês (ADR 0037)
   * @param usesReserve       a compra só cabe usando a reserva ou os investimentos: sai de uma conta deles
   *                          deixa o disponível de um mês julgado negativo, tira mais da reserva num deles ou
   *                          tem parcelas depois deles que o disponível não cobre
   * @param installmentsWithoutIncome quantas parcelas caem depois do último mês julgado (ADR 0039)
   * @param uncoveredCents    quanto dessas parcelas passa do disponível no fim do último mês julgado
   * @param reserveCoversUntil o mesmo da resposta, com a compra
   * @param extraReserveCents quanto a mais sairia da reserva nos meses sem renda depois dos julgados
   * @param savingsCutCents   quanto a compra faz guardar a menos da meta de poupança no período
   */
  public record Option(
      int installments,
      long amountCents,
      long installmentCents,
      long firstInstallmentCents,
      String lastMonth,
      long minBalanceCents,
      String minBalanceMonth,
      long minAvailableCents,
      String minAvailableMonth,
      boolean usesReserve,
      long savingsCutCents,
      int installmentsWithoutIncome,
      long uncoveredCents,
      String reserveCoversUntil,
      long extraReserveCents,
      int alreadyBrokenGoals,
      List<BrokenGoal> brokenGoals,
      List<MonthSummary> months
  ) { }

  /** @param month o mês, ou o primeiro mês avaliado do ano numa meta anual */
  public record BrokenGoal(String month, UUID goalId, GoalKind type, String label, GoalPeriod period,
                           long actualCents, long targetCents) { }

  public record MonthSummary(String month, long surplusCents, long endBalanceCents, long availableCents) { }
}
