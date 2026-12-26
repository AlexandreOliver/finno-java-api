package api.financas.enums;

/** Em qual das três partes do patrimônio o saldo de uma conta entra (ADR 0037). */
public enum MoneyBucket {
  /** O que se pode gastar: bancos, espécie, cartões (a dívida desconta) e investimentos marcados. */
  AVAILABLE,
  /** A reserva de emergência, mesmo com liquidez diária. */
  RESERVE,
  /** Investimentos que não são reserva nem foram marcados como disponíveis. */
  INVESTED
}
