package api.financas.dtos.response;

import api.financas.enums.CriterionKind;

import java.util.List;
import java.util.UUID;

/**
 * Resultado da simulação de uma compra (ADR 0028): cada número de parcelas, avaliado nos meses de
 * {@code fromMonth} a {@code toMonth}, e a opção recomendada (nula quando nenhuma cumpre os
 * critérios obrigatórios).
 */
public record SimulationResponse(String fromMonth, String toMonth, Integer recommendedInstallments, List<Option> options) {

  /**
   * Uma opção. As falhas listadas são só as novas: as que a compra causa. As que já existiam sem a
   * compra são contadas em {@code existingFailures} e não descartam a opção.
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
      boolean passesRequired,
      int newRequiredFailures,
      int newDesirableFailures,
      int existingFailures,
      List<Failure> failures,
      List<MonthSummary> months
  ) { }

  public record Failure(String month, UUID criterionId, CriterionKind kind, boolean required, String label,
                        long actualCents, long limitCents) { }

  public record MonthSummary(String month, long surplusCents, long endBalanceCents, long availableCents) { }
}
