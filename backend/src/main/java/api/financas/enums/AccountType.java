package api.financas.enums;

/** Onde o dinheiro está (ADR 0009) ou, no cartão de crédito, o que se deve (ADR 0025). */
public enum AccountType {
  CASH,
  BANK,
  /** Investimentos como CDB, Tesouro e poupança (ADR 0030). */
  INVESTMENT,
  CREDIT_CARD,
  /** O que outras pessoas devem ao usuário; criada e movimentada só pelos empréstimos (ADR 0041). */
  RECEIVABLE
}
