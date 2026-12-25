import { formatShortMonth } from '../../../shared/lib/format';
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
  /** Primeiro mês em que vale, como "2026-12" (numa anual, janeiro do primeiro ano). */
  startsOn: string;
  /** Último mês em que vale; `null` quando não tem fim. */
  endsOn: string | null;
}

export interface SaveGoalInput {
  type: TransactionType;
  categoryId: string | null;
  period: GoalPeriod;
  amountCents: number;
  /** Mês em que começa a valer; numa anual, conta o ano dele. */
  month: string;
  /** Verdadeiro para valer só neste mês (ou ano). */
  onlyThisPeriod: boolean;
}

/** Até onde vai uma mudança: só no mês (ou ano), dele em diante, ou em todos (só na exclusão). */
export type GoalChangeScope = 'ONLY_THIS' | 'FROM_THIS' | 'ALL';

export interface UpdateGoalInput {
  amountCents: number;
  month: string;
  scope: 'ONLY_THIS' | 'FROM_THIS';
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

/** "dez/2026" numa meta mensal; "2026" numa anual. */
export function formatGoalUnit(period: GoalPeriod, yearMonth: string): string {
  return period === 'MONTHLY' ? `${formatShortMonth(yearMonth)}/${yearMonth.slice(0, 4)}` : yearMonth.slice(0, 4);
}

/** "desde dez/2026", "só em jan/2027", "de dez/2026 a mar/2027". */
export function describeValidity(goal: Pick<Goal, 'period' | 'startsOn' | 'endsOn'>): string {
  const start = formatGoalUnit(goal.period, goal.startsOn);
  if (goal.endsOn === null) {
    return `desde ${start}`;
  }
  const end = formatGoalUnit(goal.period, goal.endsOn);
  return start === end ? `só em ${start}` : `de ${start} a ${end}`;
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
