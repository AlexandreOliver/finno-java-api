package api.financas.dtos.response;

import api.financas.enums.GoalKind;
import api.financas.enums.GoalPeriod;

import java.util.List;
import java.util.UUID;

/**
 * Projeção mês a mês com a situação das metas (ADRs 0028 e 0038). Receitas e despesas somam o lançado
 * (cada parcela no mês dela) e os planejados pendentes; o patrimônio parte do saldo total de hoje.
 */
public record ProjectionResponse(String today, List<Month> months) {

  /**
   * @param endBalanceCents      patrimônio no fim do mês: a soma das quatro partes abaixo
   * @param availableCents       disponível no fim do mês, já sem o que a previsão manda guardar (ADR 0037)
   * @param reserveCents         reserva de emergência no fim do mês, com o que a previsão manda para ela
   * @param investedCents        investimentos fora do disponível, com o que a previsão manda para eles
   * @param receivableCents      emprestado e ainda não devolvido; a previsão não supõe que volte (ADR 0041)
   * @param plannedSavingsCents  quanto a previsão supõe guardar no mês: o que falta da meta de poupança e
   *                             cabe no disponível; zero num mês encerrado
   * @param missingSavingsCents  a parte da meta de poupança que não cabe no disponível
   * @param hasIncome            se o mês tem renda: do atual em diante, sem ela a previsão não guarda nada
   *                             e cobre o que falta com a reserva (ADR 0039)
   * @param reserveUsedCents     quanto a previsão tira da reserva num mês sem renda
   * @param goals                as metas que valem no mês
   */
  public record Month(
      String month,
      long revenueCents,
      long expenseCents,
      long surplusCents,
      long installmentsCents,
      long endBalanceCents,
      long availableCents,
      long reserveCents,
      long investedCents,
      long receivableCents,
      long plannedSavingsCents,
      long missingSavingsCents,
      boolean hasIncome,
      long reserveUsedCents,
      List<GoalCheck> goals
  ) { }

  /**
   * Uma meta no mês (numa anual, no ano dele), em centavos. Gasto e receita comparam o lançado mais os
   * planejados pendentes; a poupança, o que cabe guardar; a reserva, a reserva no fim do mês.
   *
   * @param goalId nulo na poupança, que junta todas as metas dela, como a previsão (ADR 0037)
   * @param label  a categoria; nulo no total, na poupança e na reserva
   */
  public record GoalCheck(UUID goalId, GoalKind type, String label, GoalPeriod period, long actualCents,
                          long targetCents, boolean met) { }
}
