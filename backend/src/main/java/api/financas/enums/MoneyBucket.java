package api.financas.enums;

/** Em qual parte do patrimônio o saldo de uma conta entra, se entrar (ADRs 0037, 0041 e 0043). */
public enum MoneyBucket {
  /** O que se pode gastar: as contas tratadas como disponíveis e os cartões (a dívida desconta). */
  AVAILABLE,
  /** A reserva de emergência, mesmo com liquidez diária. */
  RESERVE,
  /** O que conta só no patrimônio e não é reserva, como os investimentos. */
  INVESTED,
  /** O que foi emprestado e ainda não voltou (ADR 0041). */
  RECEIVABLE,
  /** Fora do patrimônio, como o saldo de um cartão de transporte (ADR 0043). */
  OUTSIDE
}
