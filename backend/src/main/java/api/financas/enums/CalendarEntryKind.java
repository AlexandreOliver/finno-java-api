package api.financas.enums;

/** Como um lançamento conta no calendário (ADR 0036). */
public enum CalendarEntryKind {
  /** Receita. */
  INCOME,
  /** Gasto do dia a dia, comparado com o limite do dia. */
  DAILY,
  /** Conta planejada ou parcela, separada da receita antes do limite. */
  COMMITTED
}
