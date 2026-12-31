package api.financas.enums;

/** Como um lançamento conta no calendário (ADR 0036). */
public enum CalendarEntryKind {
  /** Receita. */
  INCOME,
  /** Gasto do dia a dia, comparado com o limite do dia. */
  DAILY,
  /** Conta planejada ou parcela, separada da receita antes do limite. */
  COMMITTED,
  /** Receita numa conta fora do disponível, como um rendimento da reserva: não muda o limite (ADR 0037). */
  OUTSIDE_INCOME,
  /** Despesa paga por uma conta fora do disponível, como uma emergência ou uma passagem: não muda o limite (ADR 0037). */
  OUTSIDE_EXPENSE
}
