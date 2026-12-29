/*
 * Análise financeira (ADRs 0028 e 0038): projeção mês a mês e simulação de uma compra em 1x, 2x, 3x...,
 * avaliada pelas metas. Os valores são centavos inteiros, como no resto da API.
 */
import { formatBRL } from '../../../shared/lib/format';
import { describeGoal, isMinimum, type GoalKind, type GoalPeriod } from '../../goals/model/goal';

/** Uma meta que deixa de ser cumprida por causa da compra; numa anual, uma vez por ano. */
export type BrokenGoal = {
  month: string;
  /** `null` na poupança, que junta todas as metas dela. */
  goalId: string | null;
  type: GoalKind;
  /** A categoria; `null` no total, na poupança e na reserva. */
  label: string | null;
  period: GoalPeriod;
  actualCents: number;
  targetCents: number;
};

export type ProjectionMonth = {
  month: string;
  revenueCents: number;
  expenseCents: number;
  surplusCents: number;
  installmentsCents: number;
  /** Patrimônio: a soma do disponível, da reserva, do investido e do emprestado. */
  endBalanceCents: number;
  /** Já sem o que a previsão manda guardar (ADR 0037). */
  availableCents: number;
  reserveCents: number;
  investedCents: number;
  /** Emprestado e ainda não devolvido; a previsão não supõe que volte (ADR 0041). Ausente numa API anterior a ele. */
  receivableCents?: number;
  /** O que a previsão supõe guardar no mês: o que falta da meta de poupança e cabe no disponível. */
  plannedSavingsCents: number;
  /** A parte da meta de poupança que não cabe no disponível. */
  missingSavingsCents: number;
  /** Sem renda prevista, a previsão não guarda nada e cobre o que falta com a reserva (ADR 0039). */
  hasIncome: boolean;
  /** Quanto a previsão tira da reserva num mês sem renda. */
  reserveUsedCents: number;
};

/** Os meses da projeção sem renda prevista. */
export function noIncomeMonths(months: ProjectionMonth[]): Set<string> {
  return new Set(months.filter(month => !month.hasIncome).map(month => month.month));
}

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
  /** Parcelas depois do último mês com renda (ADR 0039). */
  installmentsWithoutIncome: number;
  /** Quanto dessas parcelas passa do que sobra no disponível no fim daquele mês. */
  uncoveredCents: number;
  /** Até que mês sem renda a reserva cobre as despesas, com a compra. */
  reserveCoversUntil: string | null;
  /** Quanto a mais sairia da reserva nesses meses. */
  extraReserveCents: number;
  /** Metas que já não seriam cumpridas sem a compra: não pesam na recomendação. */
  alreadyBrokenGoals: number;
  brokenGoals: BrokenGoal[];
  months: { month: string; surplusCents: number; endBalanceCents: number; availableCents: number }[];
};

export type SimulationResult = {
  fromMonth: string;
  /** O último mês julgado: o último com renda prevista, ou o atual sem nenhuma (ADR 0039). */
  toMonth: string;
  hasIncome: boolean;
  /** O primeiro mês sem renda depois de `toMonth`; `null` quando não há. */
  noIncomeFrom: string | null;
  /** O disponível negativo que já existiria sem a compra. */
  shortage: { month: string; cents: number } | null;
  /** Até que mês sem renda a reserva cobre as despesas, sem a compra. */
  reserveCoversUntil: string | null;
  /** `null` quando todas as opções só cabem usando a reserva ou os investimentos. */
  recommendedInstallments: number | null;
  /** Sem metas, a recomendação só olha o disponível. */
  hasGoals: boolean;
  options: SimulationOption[];
};

/** O nome da meta, como "Gasto com Alimentação" ou "Receita total no ano". */
export function checkTitle(goal: Pick<BrokenGoal, 'type' | 'label' | 'period'>): string {
  return `${describeGoal({ type: goal.type, categoryLabel: goal.label })}${goal.period === 'YEARLY' ? ' no ano' : ''}`;
}

/** Comparação de uma meta: "R$ 900,00 de no máximo R$ 800,00". */
export function describeCheck(goal: Pick<BrokenGoal, 'type' | 'actualCents' | 'targetCents'>): string {
  return `${formatBRL(goal.actualCents)} ${isMinimum(goal.type) ? 'de no mínimo' : 'de no máximo'} ${formatBRL(goal.targetCents)}`;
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
  yearToDateExpenseCents: number;
  previousYearExpenseCents: number;
  /** Saldo das contas de reserva no fim do mês, ou o patrimônio total sem elas. */
  reserveCents: number;
  usesReserveAccounts: boolean;
  /** Meses do gasto médio que a reserva cobre; `null` sem gasto. */
  reserveMonths: number | null;
  /** Parcelas e despesas de planejados mensais ou anuais, por mês, nos 12 meses anteriores (ADR 0040). */
  averageMonthlyFixedExpense12Cents: number;
  /** Custo fixo sobre a receita, nos mesmos meses; `null` sem receitas. */
  fixedExpenseRate12Percent: number | null;
  /** Quantas categorias o usuário marcou como essenciais (ADR 0040). */
  essentialCategories: number;
  /** Gasto médio mensal nelas, nos 6 meses anteriores. */
  averageMonthlyEssentialExpense6Cents: number;
  /** Meses desse gasto que a reserva cobre; `null` sem gasto nelas. */
  essentialReserveMonths: number | null;
}
