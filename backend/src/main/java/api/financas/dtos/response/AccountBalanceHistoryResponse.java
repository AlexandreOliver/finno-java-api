package api.financas.dtos.response;

import api.financas.enums.AccountType;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Saldo de cada conta no fim de cada mês de um ano, com o que entrou e saiu dela no mês
 * (ADR 0021). Em cada mês, a soma dos saldos das contas é o ponto de {@link BalanceHistoryResponse}.
 */
public record AccountBalanceHistoryResponse(int year, List<AccountHistory> accounts) {

  /**
   * @param openedOn data de abertura; meses que terminam antes dela não contam o saldo inicial (ADR 0014)
   * @param points   um ponto por mês já iniciado no fuso informado, de janeiro em diante
   */
  public record AccountHistory(
      UUID accountId,
      String label,
      AccountType type,
      String institutionName,
      LocalDate openedOn,
      List<Point> points
  ) { }

  /**
   * @param month             mês como {@code "2026-01"}
   * @param balanceCents      saldo no fim do mês; no mês corrente, o saldo de agora
   * @param revenueCents      receitas lançadas na conta no mês
   * @param expenseCents      despesas lançadas na conta no mês, como valor positivo
   * @param transfersInCents  transferências recebidas no mês
   * @param transfersOutCents transferências enviadas no mês, como valor positivo
   */
  public record Point(
      String month,
      long balanceCents,
      long revenueCents,
      long expenseCents,
      long transfersInCents,
      long transfersOutCents
  ) { }
}
