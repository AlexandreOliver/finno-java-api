package api.financas.persistence;

/** Quantidade e somas, em centavos, de todas as movimentações que atendem a um filtro da lista unificada. */
public record MovementTotals(long count, long revenueCents, long expenseCents, long transfersCents, long refundsCents) {
  public static final MovementTotals EMPTY = new MovementTotals(0, 0, 0, 0, 0);
}
