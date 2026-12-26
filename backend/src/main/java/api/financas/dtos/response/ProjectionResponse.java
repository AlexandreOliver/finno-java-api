package api.financas.dtos.response;

import api.financas.enums.CriterionKind;

import java.util.List;
import java.util.UUID;

/**
 * Projeção mês a mês com a avaliação dos critérios (ADR 0028). Receitas e despesas somam o lançado
 * (cada parcela no mês dela) e os planejados pendentes; o patrimônio parte do saldo total de hoje.
 */
public record ProjectionResponse(String today, List<Month> months) {

  /**
   * @param endBalanceCents      patrimônio no fim do mês: a soma das três partes abaixo
   * @param availableCents       disponível no fim do mês, já sem o que a previsão manda guardar (ADR 0037)
   * @param reserveCents         reserva de emergência no fim do mês, com o que a previsão manda para ela
   * @param investedCents        investimentos fora do disponível, com o que a previsão manda para eles
   * @param plannedSavingsCents  quanto a previsão supõe guardar no mês: o que falta da meta de poupança e
   *                             cabe no disponível; zero num mês encerrado
   * @param missingSavingsCents  a parte da meta de poupança que não cabe no disponível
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
      long plannedSavingsCents,
      long missingSavingsCents,
      List<Check> checks
  ) { }

  /** Resultado de um critério no mês: passa quando todos os itens passam. */
  public record Check(UUID criterionId, CriterionKind kind, boolean required, boolean passed, List<Item> items) { }

  /**
   * O que foi comparado: o valor previsto e o limite, em centavos. Nas metas, um item por meta;
   * no teto da fatura, o cartão; nos demais, um item sem rótulo.
   */
  public record Item(String label, long actualCents, long limitCents, boolean passed) { }
}
