/*
 * Análise financeira (ADRs 0028 e 0038): projeção mês a mês com as metas e simulação de uma compra em
 * 1x, 2x, 3x... Os valores são centavos inteiros, como no resto da API.
 */
import { formatBRL } from '../../../shared/lib/format';
import { describeGoal, isMinimum, type GoalKind, type GoalPeriod } from '../../goals/model/goal';

type GoalComparison = {
  /** `null` na poupança, que junta todas as metas dela. */
  goalId: string | null;
  type: GoalKind;
  /** A categoria; `null` no total, na poupança e na reserva. */
  label: string | null;
  period: GoalPeriod;
  actualCents: number;
  targetCents: number;
};

/** Uma meta num mês da projeção (numa anual, no ano dele). */
export type GoalCheck = GoalComparison & { met: boolean };

/** Uma meta que deixa de ser cumprida por causa da compra; numa anual, uma vez por ano. */
export type BrokenGoal = GoalComparison & { month: string };

export type ProjectionMonth = {
  month: string;
  revenueCents: number;
  expenseCents: number;
  surplusCents: number;
  installmentsCents: number;
  /** Patrimônio: a soma do disponível, da reserva e do investido. */
  endBalanceCents: number;
  /** Já sem o que a previsão manda guardar (ADR 0037). */
  availableCents: number;
  reserveCents: number;
  investedCents: number;
  /** O que a previsão supõe guardar no mês: o que falta da meta de poupança e cabe no disponível. */
  plannedSavingsCents: number;
  /** A parte da meta de poupança que não cabe no disponível. */
  missingSavingsCents: number;
  goals: GoalCheck[];
};

export type Projection = { today: string; months: ProjectionMonth[] };

export type SimulationInput = {
  description: string | null;
  amountCents: number;
  cashAmountCents: number | null;
  accountId: string;
  categoryId: string;
  date: string;
  maxInstallments: number;
};

export type SimulationOption = {
  installments: number;
  amountCents: number;
  installmentCents: number;
  firstInstallmentCents: number;
  lastMonth: string;
  minBalanceCents: number;
  minBalanceMonth: string;
  /** O menor disponível no fim de um mês (ADR 0037). */
  minAvailableCents: number;
  minAvailableMonth: string;
  /** Só cabe usando a reserva ou os investimentos. */
  usesReserve: boolean;
  /** Quanto a compra faz guardar a menos da meta de poupança. */
  savingsCutCents: number;
  /** Metas que já não seriam cumpridas sem a compra: não pesam na recomendação. */
  alreadyBrokenGoals: number;
  brokenGoals: BrokenGoal[];
  months: { month: string; surplusCents: number; endBalanceCents: number; availableCents: number }[];
};

export type SimulationResult = {
  fromMonth: string;
  toMonth: string;
  /** `null` quando todas as opções só cabem usando a reserva ou os investimentos. */
  recommendedInstallments: number | null;
  /** Sem metas, a recomendação só olha o disponível. */
  hasGoals: boolean;
  options: SimulationOption[];
};

/**
 * A reserva não pesa: ela é formada aos poucos, e qualquer compra aumenta o gasto médio que define o
 * alvo dela. Usar a reserva já tira a opção da recomendação.
 */
export function weighs(goal: Pick<GoalComparison, 'type'>): boolean {
  return goal.type !== 'EMERGENCY_RESERVE';
}

/** O nome da meta, como "Gasto com Alimentação" ou "Receita total no ano". */
export function checkTitle(goal: Pick<GoalComparison, 'type' | 'label' | 'period'>): string {
  return `${describeGoal({ type: goal.type, categoryLabel: goal.label })}${goal.period === 'YEARLY' ? ' no ano' : ''}`;
}

/** Comparação de uma meta: "R$ 900,00 de no máximo R$ 800,00". */
export function describeCheck(goal: Pick<GoalComparison, 'type' | 'actualCents' | 'targetCents'>): string {
  return `${formatBRL(goal.actualCents)} ${isMinimum(goal.type) ? 'de no mínimo' : 'de no máximo'} ${formatBRL(goal.targetCents)}`;
}

/** "1 meta não cumprida", "3 metas não cumpridas". */
export function brokenLabel(count: number): string {
  return count === 1 ? '1 meta não cumprida' : `${count} metas não cumpridas`;
}

/** Indicadores de `GET /api/v1/statistics` (ADR 0030), em relação a um mês de referência. */
export interface Statistics {
  month: string;
  /** Gasto médio mensal dos 6 meses anteriores, só com o lançado. */
  averageMonthlyExpense6Cents: number;
  /** Quantos meses entraram na média (menos de 6 no começo do uso). */
  averageMonths6: number;
  averageMonthlyExpense12Cents: number;
  averageMonths12: number;
  averageMonthlyRevenue12Cents: number;
  /** (receitas − despesas) / receitas nos 12 meses anteriores; `null` sem receitas. */
  averageSavingsRate12Percent: number | null;
  last12MonthsExpenseCents: number;
  yearToDateExpenseCents: number;
  previousYearExpenseCents: number;
  /** Saldo das contas de reserva no fim do mês, ou o patrimônio total sem elas. */
  reserveCents: number;
  usesReserveAccounts: boolean;
  /** Meses do gasto médio que a reserva cobre; `null` sem gasto. */
  reserveMonths: number | null;
}
