/*
 * Análise financeira (ADR 0028): critérios configuráveis, projeção mês a mês e simulação de uma
 * compra em 1x, 2x, 3x... Os valores são centavos inteiros, como no resto da API.
 */
import { formatBRL } from '../../../shared/lib/format';

export const CRITERION_KINDS = [
  'MIN_SURPLUS',
  'MIN_RESERVE',
  'CATEGORY_GOALS',
  'TOTAL_SPENDING_GOALS',
  'REVENUE_GOALS',
  'MIN_SAVINGS_RATE',
  'MAX_INSTALLMENT_LOAD',
  'CARD_INVOICE_CEILING',
] as const;

export type CriterionKind = (typeof CRITERION_KINDS)[number];

export type Criterion = {
  id: string;
  kind: CriterionKind;
  /** Obrigatório: a opção que falha é descartada. Desejável: a opção perde pontos. */
  required: boolean;
  amountCents: number | null;
  percent: number | null;
  months: number | null;
  accountId: string | null;
  accountLabel: string | null;
};

export type SaveCriterionInput = Omit<Criterion, 'id' | 'accountLabel'>;

export type CheckItem = { label: string | null; actualCents: number; limitCents: number; passed: boolean };

export type Check = { criterionId: string; kind: CriterionKind; required: boolean; passed: boolean; items: CheckItem[] };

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
  checks: Check[];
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

export type SimulationFailure = {
  month: string;
  criterionId: string;
  kind: CriterionKind;
  required: boolean;
  label: string | null;
  actualCents: number;
  limitCents: number;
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
  passesRequired: boolean;
  newRequiredFailures: number;
  newDesirableFailures: number;
  existingFailures: number;
  failures: SimulationFailure[];
  months: { month: string; surplusCents: number; endBalanceCents: number; availableCents: number }[];
};

export type SimulationResult = {
  fromMonth: string;
  toMonth: string;
  recommendedInstallments: number | null;
  options: SimulationOption[];
};

export const criterionTitle: Record<CriterionKind, string> = {
  MIN_SURPLUS: 'Sobra mínima no mês',
  MIN_RESERVE: 'Reserva mínima',
  CATEGORY_GOALS: 'Metas de gasto por categoria',
  TOTAL_SPENDING_GOALS: 'Meta de gasto total',
  REVENUE_GOALS: 'Metas de receita',
  MIN_SAVINGS_RATE: 'Taxa de poupança mínima',
  MAX_INSTALLMENT_LOAD: 'Peso das parcelas',
  CARD_INVOICE_CEILING: 'Teto da fatura',
};

/** O que cada tipo testa, para quem escolhe um critério novo. */
export const criterionHint: Record<CriterionKind, string> = {
  MIN_SURPLUS: 'Receitas menos despesas do mês ficam pelo menos neste valor.',
  MIN_RESERVE: 'A reserva de emergência no fim do mês cobre um valor ou alguns meses do gasto médio (6 meses anteriores). Conta também o que falta guardar da meta de poupança. Sem contas de reserva, vale o patrimônio total.',
  CATEGORY_GOALS: 'Nenhuma meta de gasto por categoria passa do teto.',
  TOTAL_SPENDING_GOALS: 'A meta de gasto total, mensal ou anual, não passa do teto.',
  REVENUE_GOALS: 'As metas de receita chegam ao mínimo.',
  MIN_SAVINGS_RATE: 'A sobra do mês é pelo menos esta porcentagem da receita.',
  MAX_INSTALLMENT_LOAD: 'As parcelas do mês somam no máximo esta porcentagem da receita.',
  CARD_INVOICE_CEILING: 'A fatura do cartão fica abaixo deste valor.',
};

/** A regra do critério em uma linha, como "Sobra ≥ 10% da receita". */
export function describeCriterion(criterion: Pick<Criterion, 'kind' | 'amountCents' | 'percent' | 'months' | 'accountLabel'>): string {
  const amount = formatBRL(criterion.amountCents ?? 0);
  switch (criterion.kind) {
    case 'MIN_SURPLUS':
      return `Receitas − despesas ≥ ${amount}`;
    case 'MIN_RESERVE':
      return criterion.months !== null
        ? `Reserva ≥ ${criterion.months} ${criterion.months === 1 ? 'mês' : 'meses'} do gasto médio`
        : `Reserva ≥ ${amount}`;
    case 'CATEGORY_GOALS':
      return 'Nenhuma meta de categoria estourada';
    case 'TOTAL_SPENDING_GOALS':
      return 'Gasto total dentro da meta';
    case 'REVENUE_GOALS':
      return 'Receitas alcançam as metas';
    case 'MIN_SAVINGS_RATE':
      return `Sobra ≥ ${criterion.percent ?? 0}% da receita`;
    case 'MAX_INSTALLMENT_LOAD':
      return `Parcelas ≤ ${criterion.percent ?? 0}% da receita`;
    case 'CARD_INVOICE_CEILING':
      return `Fatura ${criterion.accountLabel ? `do ${criterion.accountLabel} ` : ''}≤ ${amount}`;
  }
}

/** Se o limite é um mínimo (≥) ou um teto (≤), para escrever "de" ou "acima de". */
export function isMinimum(kind: CriterionKind): boolean {
  return kind === 'MIN_SURPLUS' || kind === 'MIN_RESERVE' || kind === 'MIN_SAVINGS_RATE' || kind === 'REVENUE_GOALS';
}

/** Comparação de um item: "R$ 900,00 de no máximo R$ 800,00". */
export function describeItem(kind: CriterionKind, item: Pick<CheckItem, 'actualCents' | 'limitCents'>): string {
  return `${formatBRL(item.actualCents)} ${isMinimum(kind) ? 'de no mínimo' : 'de no máximo'} ${formatBRL(item.limitCents)}`;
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
