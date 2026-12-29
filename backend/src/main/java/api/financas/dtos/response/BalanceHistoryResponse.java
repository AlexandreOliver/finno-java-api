package api.financas.dtos.response;

import java.util.List;

/**
 * Saldo total do usuário no fim de cada mês de um ano (ADR 0013).
 *
 * @param points um ponto por mês já iniciado no fuso informado, de janeiro em diante; vazio para anos futuros
 */
public record BalanceHistoryResponse(int year, List<Point> points) {
  /**
   * @param month        mês como {@code "2026-01"}
   * @param balanceCents soma dos saldos das contas no fim do mês; no mês corrente, o saldo de agora
   * @param availableCents a parte disponível (ADR 0037); as quatro somam {@code balanceCents}. As marcas das
   *                       contas são as de hoje, também nos meses passados
   * @param reserveCents   a parte da reserva de emergência
   * @param investedCents  a parte em investimentos que não contam como disponível
   * @param receivableCents o que foi emprestado e ainda não voltou (ADR 0041)
   */
  public record Point(String month, long balanceCents, long availableCents, long reserveCents, long investedCents,
                      long receivableCents) { }
}
