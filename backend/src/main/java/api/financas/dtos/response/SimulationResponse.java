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
 * @param hasGoals se alguma meta foi avaliada; sem metas, a recomendação só olha o disponível
 */
public record SimulationResponse(String fromMonth, String toMonth, Integer recommendedInstallments, boolean hasGoals,
                                 List<Option> options) {

  /**
   * Uma opção. {@code brokenGoals} são as metas que deixam de ser cumpridas por causa da compra, uma
   * por mês (numa meta anual, uma por ano). As que já não seriam cumpridas sem ela são contadas em
   * {@code alreadyBrokenGoals} e não pesam na recomendação.
   *
   * @param minAvailableCents o menor disponível no fim de um mês (ADR 0037)
   * @param usesReserve       a compra só cabe usando a reserva ou os investimentos: sai de uma conta deles
   *                          ou deixa o disponível de algum mês negativo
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
      int alreadyBrokenGoals,
      List<BrokenGoal> brokenGoals,
      List<MonthSummary> months
  ) { }

  /** @param month o mês, ou o primeiro mês avaliado do ano numa meta anual */
  public record BrokenGoal(String month, UUID goalId, GoalKind type, String label, GoalPeriod period,
                           long actualCents, long targetCents) { }

  public record MonthSummary(String month, long surplusCents, long endBalanceCents, long availableCents) { }
}
