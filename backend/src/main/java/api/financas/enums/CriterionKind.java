package api.financas.enums;

/** Tipos prontos de critério da análise financeira (ADR 0028). */
public enum CriterionKind {
  /** Receitas menos despesas do mês de pelo menos {@code amountCents}. */
  MIN_SURPLUS,
  /** Patrimônio no fim do mês de pelo menos {@code amountCents} ou {@code months} meses de despesa média. */
  MIN_RESERVE,
  /** Nenhuma meta de gasto por categoria passa do teto. */
  CATEGORY_GOALS,
  /** Nenhuma meta de gasto total (mensal ou anual) passa do teto. */
  TOTAL_SPENDING_GOALS,
  /** Todas as metas de receita chegam ao mínimo. */
  REVENUE_GOALS,
  /** Sobra do mês de pelo menos {@code percent}% da receita. */
  MIN_SAVINGS_RATE,
  /** Parcelas do mês de no máximo {@code percent}% da receita. */
  MAX_INSTALLMENT_LOAD,
  /** Fatura do cartão {@code accountId} de no máximo {@code amountCents}. */
  CARD_INVOICE_CEILING
}
