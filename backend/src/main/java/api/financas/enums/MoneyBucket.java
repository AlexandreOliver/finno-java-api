package api.financas.enums;

/** Em qual das quatro partes do patrimônio o saldo de uma conta entra (ADRs 0037 e 0041). */
public enum MoneyBucket {
  /** O que se pode gastar: bancos, espécie, cartões (a dívida desconta) e investimentos marcados. */
  AVAILABLE,
  /** A reserva de emergência, mesmo com liquidez diária. */
  RESERVE,
  /** Investimentos que não são reserva nem foram marcados como disponíveis. */
  INVESTED,
  /** O que foi emprestado e ainda não voltou (ADR 0041). */
  RECEIVABLE
}
