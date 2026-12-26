import { formatBRL, formatShortMonth } from '../../../shared/lib/format';

/** Período de uma meta (ADR 0027): cada mês ou cada ano. */
export type GoalPeriod = 'MONTHLY' | 'YEARLY';

/**
 * Tipo de meta: gasto (`SAIDA`, um teto) e receita (`ENTRADA`, um mínimo), da ADR 0027; poupança
 * (`SAVINGS`) e reserva de emergência (`EMERGENCY_RESERVE`), da ADR 0030.
 */
export type GoalKind = 'SAIDA' | 'ENTRADA' | 'SAVINGS' | 'EMERGENCY_RESERVE';

export const GOAL_KINDS: GoalKind[] = ['SAIDA', 'ENTRADA', 'SAVINGS', 'EMERGENCY_RESERVE'];

export interface Goal {
  id: string;
  type: GoalKind;
  /** `null` na meta do total. Na poupança, a categoria de receita da base do percentual. */
  categoryId: string | null;
  categoryLabel: string | null;
  period: GoalPeriod;
  /** `null` na poupança em percentual e na reserva em meses. */
  amountCents: number | null;
  /** Poupança: percentual das receitas. */
  percent: number | null;
  /** Reserva: meses do gasto médio. */
  months: number | null;
  /** Primeiro mês em que vale, como "2026-12" (numa anual, janeiro do primeiro ano). */
  startsOn: string;
  /** Último mês em que vale; `null` quando não tem fim. */
  endsOn: string | null;
}

export interface SaveGoalInput {
  type: GoalKind;
  categoryId: string | null;
  period: GoalPeriod;
  amountCents: number | null;
  percent: number | null;
  months: number | null;
  /** Mês em que começa a valer; numa anual, conta o ano dele. */
  month: string;
  /** Verdadeiro para valer só neste mês (ou ano). */
  onlyThisPeriod: boolean;
}

/** Até onde vai uma mudança: só no mês (ou ano), dele em diante, ou em todos (só na exclusão). */
export type GoalChangeScope = 'ONLY_THIS' | 'FROM_THIS' | 'ALL';

export interface UpdateGoalInput {
  amountCents: number | null;
  percent: number | null;
  months: number | null;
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
  type: GoalKind;
  categoryId: string | null;
  categoryLabel: string | null;
  period: GoalPeriod;
  amountCents: number | null;
  percent: number | null;
  months: number | null;
  /** O alvo: o valor da meta ou o calculado a partir de `baseCents`. */
  targetCents: number;
  /** Poupança: as receitas do mês da base; reserva: o gasto médio dos 6 meses anteriores. */
  baseCents: number | null;
  periodStart: string;
  periodEnd: string;
  /** Lançado no período, cada parcela no mês dela. */
  realizedCents: number;
  /** Planejados pendentes com data no período. */
  pendingCents: number;
  status: GoalStatus;
  /** Poupança e reserva: há contas marcadas como reserva de emergência. */
  usesReserveAccounts: boolean;
  /** A reserva alcança a meta do mês: a poupança conta também o que vai para investimentos (ADR 0037). */
  reserveComplete: boolean;
  /** Reserva: o mês em que o alvo é alcançado no ritmo dos últimos meses. */
  estimatedCompletion: string | null;
}

/** "Gasto com Alimentação", "Receita total", "Poupança do Salário", "Reserva de emergência". */
export function describeGoal(goal: Pick<Goal, 'type' | 'categoryLabel'>): string {
  if (goal.type === 'SAVINGS') {
    return goal.categoryLabel ? `Poupança do ${goal.categoryLabel}` : 'Poupança';
  }
  if (goal.type === 'EMERGENCY_RESERVE') {
    return 'Reserva de emergência';
  }
  const noun = goal.type === 'SAIDA' ? 'Gasto' : 'Receita';
  return goal.categoryLabel ? `${noun} com ${goal.categoryLabel}` : `${noun} total`;
}

/** "No máximo R$ 800,00 por mês", "Guardar 30% das receitas por mês", "6 meses do gasto médio". */
export function describeTarget(goal: Pick<Goal, 'type' | 'amountCents' | 'percent' | 'months' | 'period' | 'categoryLabel'>): string {
  const amount = goal.amountCents === null ? '' : formatBRL(goal.amountCents);
  switch (goal.type) {
    case 'SAIDA':
      return `No máximo ${amount} ${periodLabel(goal.period)}`;
    case 'ENTRADA':
      return `Pelo menos ${amount} ${periodLabel(goal.period)}`;
    case 'SAVINGS':
      return goal.percent !== null
        ? `Guardar ${goal.percent}% ${goal.categoryLabel ? `do ${goal.categoryLabel}` : 'das receitas'} por mês`
        : `Guardar ${amount} por mês`;
    case 'EMERGENCY_RESERVE':
      return goal.months !== null ? `${goal.months} meses do gasto médio` : `Pelo menos ${amount}`;
  }
}

/** Um mínimo: receita, poupança e reserva. Um teto: gasto. */
export const isMinimum = (type: GoalKind) => type !== 'SAIDA';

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
