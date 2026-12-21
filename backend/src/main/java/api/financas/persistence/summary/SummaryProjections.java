package api.financas.persistence.summary;

import api.financas.enums.TransactionType;

import java.util.UUID;

/** Linhas das consultas de agregação usadas pelos resumos. As somas são {@code long} em centavos. */
public final class SummaryProjections {
  private SummaryProjections() {
  }

  public record TypeTotal(TransactionType type, Long totalCents) { }

  public record CategoryTotal(UUID categoryId, String categoryLabel, Long totalCents) { }

  public record AccountTotal(UUID accountId, Long totalCents) { }

  /** Variação líquida (receitas menos despesas) de um mês do calendário local. */
  public record MonthNet(Integer year, Integer month, Long netCents) { }
}
