package api.financas.persistence;

/** Quantidade e somas, em centavos, de todas as movimentações que atendem a um filtro. */
public record TransactionTotals(long count, long revenueCents, long expenseCents) {
  public static final TransactionTotals EMPTY = new TransactionTotals(0, 0, 0);
}
