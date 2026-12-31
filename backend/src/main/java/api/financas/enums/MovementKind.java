package api.financas.enums;

/**
 * Tipo de uma movimentação no livro-razão (ADR 0020). Receitas e despesas usam os mesmos nomes
 * de {@link TransactionType}; a transferência só redistribui o dinheiro entre contas (ADR 0007), e o
 * reembolso devolve o de uma compra, descontado da despesa dela (ADR 0042).
 */
public enum MovementKind {
  ENTRADA,
  SAIDA,
  TRANSFERENCIA,
  REEMBOLSO;

  public static MovementKind of(TransactionType type) {
    return type == TransactionType.ENTRADA ? ENTRADA : SAIDA;
  }

  /** O tipo de receita ou despesa; transferências e reembolsos não têm um. */
  public TransactionType transactionType() {
    return switch (this) {
      case ENTRADA -> TransactionType.ENTRADA;
      case SAIDA -> TransactionType.SAIDA;
      case TRANSFERENCIA, REEMBOLSO -> throw new IllegalStateException(this + " não é receita nem despesa.");
    };
  }
}
