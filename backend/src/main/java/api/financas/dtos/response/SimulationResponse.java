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
   */
  public record Option(
      int installments,
      long amountCents,
      long installmentCents,
      long firstInstallmentCents,
      String lastMonth,
      long minBalanceCents,
      String minBalanceMonth,
      boolean passesRequired,
      int newRequiredFailures,
      int newDesirableFailures,
      int existingFailures,
      List<Failure> failures,
      List<MonthSummary> months
  ) { }

  public record Failure(String month, UUID criterionId, CriterionKind kind, boolean required, String label,
                        long actualCents, long limitCents) { }

  public record MonthSummary(String month, long surplusCents, long endBalanceCents) { }
}
