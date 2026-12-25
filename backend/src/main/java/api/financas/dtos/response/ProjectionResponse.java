package api.financas.dtos.response;

import api.financas.enums.CriterionKind;

import java.util.List;
import java.util.UUID;

/**
 * Projeção mês a mês com a avaliação dos critérios (ADR 0028). Receitas e despesas somam o lançado
 * (cada parcela no mês dela) e os planejados pendentes; o patrimônio parte do saldo total de hoje.
 */
public record ProjectionResponse(String today, List<Month> months) {

  public record Month(
      String month,
      long revenueCents,
      long expenseCents,
      long surplusCents,
      long installmentsCents,
      long endBalanceCents,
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
