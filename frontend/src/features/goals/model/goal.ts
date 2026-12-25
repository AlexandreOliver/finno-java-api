import type { TransactionType } from '../../finance/model';

/** Período de uma meta (ADR 0027): cada mês ou cada ano. */
export type GoalPeriod = 'MONTHLY' | 'YEARLY';

/** Uma meta de gasto (`SAIDA`, um teto) ou de receita (`ENTRADA`, um mínimo). */
export interface Goal {
  id: string;
  type: TransactionType;
  /** `null` na meta do total. */
  categoryId: string | null;
  categoryLabel: string | null;
  period: GoalPeriod;
  amountCents: number;
}

export interface SaveGoalInput {
  type: TransactionType;
  categoryId: string | null;
  period: GoalPeriod;
  amountCents: number;
}

/**
 * Situação no período. Gasto: dentro do teto, em risco (com os planejados pendentes passa) ou
 * estourada. Receita: atingida, no caminho (com os pendentes alcança) ou abaixo.
 */
export type GoalStatus = 'WITHIN' | 'AT_RISK' | 'EXCEEDED' | 'REACHED' | 'ON_TRACK' | 'BELOW';

export interface GoalProgress {
  goalId: string;
  type: TransactionType;
  categoryId: string | null;
  categoryLabel: string | null;
  period: GoalPeriod;
  amountCents: number;
  periodStart: string;
  periodEnd: string;
  /** Lançado no período, cada parcela no mês dela. */
  realizedCents: number;
  /** Planejados pendentes com data no período. */
  pendingCents: number;
  status: GoalStatus;
}

/** "Gasto com Alimentação", "Gasto total", "Receita total". */
export function describeGoal(goal: Pick<Goal, 'type' | 'categoryLabel'>): string {
  const noun = goal.type === 'SAIDA' ? 'Gasto' : 'Receita';
  return goal.categoryLabel ? `${noun} com ${goal.categoryLabel}` : `${noun} total`;
}

export const periodLabel = (period: GoalPeriod) => (period === 'MONTHLY' ? 'por mês' : 'por ano');

export const statusLabel: Record<GoalStatus, string> = {
  WITHIN: 'Dentro da meta',
  AT_RISK: 'Em risco',
  EXCEEDED: 'Estourada',
  REACHED: 'Atingida',
  ON_TRACK: 'No caminho',
  BELOW: 'Abaixo',
};
