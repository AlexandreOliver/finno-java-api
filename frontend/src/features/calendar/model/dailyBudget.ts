/** Como um lançamento conta no calendário (ADR 0036). `OUTSIDE_*` é da reserva ou de um investimento, fora do limite (ADR 0037). */
export type CalendarEntryKind = 'INCOME' | 'DAILY' | 'COMMITTED' | 'OUTSIDE_INCOME' | 'OUTSIDE_EXPENSE';

export const isIncome = (kind: CalendarEntryKind) => kind === 'INCOME' || kind === 'OUTSIDE_INCOME';

export type CalendarEntry = {
  kind: CalendarEntryKind;
  description: string;
  categoryLabel: string;
  amountCents: number;
  /** Planejado que ainda não foi lançado. */
  pending: boolean;
  installment: number;
  installments: number;
};

export type CalendarDay = {
  /** "2026-12-18". */
  date: string;
  limitCents: number;
  /** Gasto do dia a dia, sem as contas separadas. */
  spentCents: number;
  /** Contas planejadas e parcelas que caem no dia. */
  committedCents: number;
  entries: CalendarEntry[];
};

export type DailyBudget = {
  month: string;
  today: string;
  incomeCents: number;
  hasSavingsGoal: boolean;
  savingsCents: number;
  savingsPercent: number | null;
  committedCents: number;
  freeCents: number;
  baseLimitCents: number;
  averageIncomeCents: number;
  /** Nulos num mês futuro. */
  averageSpentCents: number | null;
  projectedSavingsCents: number | null;
  days: CalendarDay[];
};

export type DayStatus = 'future' | 'within' | 'over';

export function statusOf(day: CalendarDay, today: string): DayStatus {
  if (day.date > today) {
    return 'future';
  }
  return day.spentCents > day.limitCents ? 'over' : 'within';
}

/** Quantas casas vazias antes do dia 1, com a semana começando no domingo. */
export function leadingBlanks(month: string): number {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1, 1)).getUTCDay();
}

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/** "2026-12-12" → "Sábado, 12/12". */
export function describeDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${weekday}, ${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`;
}
