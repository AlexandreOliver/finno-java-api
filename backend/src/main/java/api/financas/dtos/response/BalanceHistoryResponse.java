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
   */
  public record Point(String month, long balanceCents) { }
}
