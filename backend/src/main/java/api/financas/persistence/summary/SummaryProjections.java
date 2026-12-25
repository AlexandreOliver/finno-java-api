package api.financas.persistence.summary;

import api.financas.enums.MovementKind;

import java.util.UUID;

/** Linhas das consultas de agregação usadas pelos resumos. As somas são {@code long} em centavos. */
public final class SummaryProjections {
  private SummaryProjections() {
  }

  public record KindTotal(MovementKind kind, Long totalCents) { }

  public record CategoryTotal(UUID categoryId, String categoryLabel, Long totalCents) { }

  /**
   * Quanto o saldo de uma conta mudou num período, somando todas as suas linhas, e quanto
   * dessa mudança veio de transferências recebidas e enviadas.
   */
  public record AccountChangeTotal(UUID accountId, Long netCents, Long transfersInCents, Long transfersOutCents) { }

  /** Variação líquida de um mês do calendário local. */
  public record MonthNet(Integer year, Integer month, Long netCents) { }

  /** Soma de uma categoria num mês do calendário local (ADR 0031). */
  public record CategoryMonthTotal(UUID categoryId, String categoryLabel, Integer year, Integer month, Long totalCents) { }
}
