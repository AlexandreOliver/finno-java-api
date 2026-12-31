package api.financas.enums;

/** Como o Finno trata o dinheiro que está numa conta (ADR 0043). */
public enum WealthTreatment {
  /** Pode ser gasto: conta no saldo disponível e no patrimônio. */
  AVAILABLE,
  /** Conta no patrimônio, mas não no disponível: a reserva, os investimentos e o emprestado. */
  NET_WORTH_ONLY,
  /**
   * Fora do disponível e do patrimônio, como um cartão de transporte: o dinheiro não volta. Transferir para
   * ela é despesa, e o que se lança nela só muda o saldo dela.
   */
  OUTSIDE
}
