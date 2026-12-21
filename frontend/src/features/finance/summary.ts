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
