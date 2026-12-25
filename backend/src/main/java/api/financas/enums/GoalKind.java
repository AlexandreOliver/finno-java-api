package api.financas.enums;

/**
 * Tipo de meta. {@code SAIDA} e {@code ENTRADA} são as metas de gasto (teto) e de receita (mínimo)
 * da ADR 0027; {@code SAVINGS} e {@code EMERGENCY_RESERVE}, as metas de poupança e de reserva de
 * emergência da ADR 0030.
 */
public enum GoalKind {
  SAIDA,
  ENTRADA,
  SAVINGS,
  EMERGENCY_RESERVE;

  /** O tipo de lançamento somado pela meta; nulo na poupança e na reserva. */
  public TransactionType flowType() {
    return switch (this) {
      case SAIDA -> TransactionType.SAIDA;
      case ENTRADA -> TransactionType.ENTRADA;
      case SAVINGS, EMERGENCY_RESERVE -> null;
    };
  }
}
