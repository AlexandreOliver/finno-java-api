import type { Transaction } from './model';

/** Valor com sinal: receitas positivas, despesas negativas (ADR 0003). */
export function signedAmount(transaction: Pick<Transaction, 'type' | 'amountCents'>): number {
  return transaction.type === 'ENTRADA' ? transaction.amountCents : -transaction.amountCents;
}

/** Parte das receitas que sobrou; zero quando não houve receita. */
export function savingsRate(revenueCents: number, resultCents: number): number {
  return revenueCents > 0 ? resultCents / revenueCents : 0;
}

/** Mês anterior a "2026-01" é "2025-12". */
export function previousMonthOf(yearMonth: string): string {
  const [year, month] = yearMonth.split('-').map(Number);
  return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`;
}

/** Mês seguinte a "2026-12" é "2027-01". */
export function nextMonthOf(yearMonth: string): string {
  const [year, month] = yearMonth.split('-').map(Number);
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`;
}

/** Primeiro e último dia do mês, inclusivos: "2026-02" → 2026-02-01 a 2026-02-28. */
export function monthRange(yearMonth: string): { from: string; to: string } {
  const [year, month] = yearMonth.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { from: `${yearMonth}-01`, to: `${yearMonth}-${String(lastDay).padStart(2, '0')}` };
}
