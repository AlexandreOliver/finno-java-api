import { ApiError, throwResponseError } from '../../../shared/api/ApiError';
import { authorizedFetch } from '../../auth/api/authApi';
import { GOAL_KINDS, type GoalKind } from '../../goals/model/goal';
import {
  type Projection,
  type SimulationInput,
  type SimulationResult,
  type Statistics,
} from '../model/analysis';

const ANALYSIS = '/api/v1/analysis';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

const isInt = (value: unknown) => Number.isInteger(value);
const isIntOrNull = (value: unknown) => value === null || Number.isInteger(value);
const isStringOrNull = (value: unknown) => value === null || typeof value === 'string';
const isPeriod = (value: unknown) => value === 'MONTHLY' || value === 'YEARLY';

function isBrokenGoal(value: unknown): boolean {
  return isRecord(value) && typeof value.month === 'string' && isStringOrNull(value.goalId)
    && GOAL_KINDS.includes(value.type as GoalKind) && isStringOrNull(value.label) && isPeriod(value.period)
    && isInt(value.actualCents) && isInt(value.targetCents);
}

function isProjection(value: unknown): value is Projection {
  return isRecord(value) && typeof value.today === 'string' && Array.isArray(value.months) && value.months.every(month =>
    isRecord(month) && typeof month.month === 'string'
    && ['revenueCents', 'expenseCents', 'surplusCents', 'installmentsCents', 'endBalanceCents',
      'availableCents', 'reserveCents', 'investedCents', 'plannedSavingsCents', 'missingSavingsCents',
      'reserveUsedCents'].every(key => isInt(month[key]))
    && (month.receivableCents === undefined || isInt(month.receivableCents))
    && typeof month.hasIncome === 'boolean');
}

function isSimulation(value: unknown): value is SimulationResult {
  return isRecord(value) && typeof value.fromMonth === 'string' && typeof value.toMonth === 'string'
    && isIntOrNull(value.recommendedInstallments) && typeof value.hasGoals === 'boolean'
    && typeof value.hasIncome === 'boolean' && isStringOrNull(value.noIncomeFrom) && isStringOrNull(value.reserveCoversUntil)
    && (value.shortage === null || (isRecord(value.shortage) && typeof value.shortage.month === 'string' && isInt(value.shortage.cents)))
    && Array.isArray(value.options) && value.options.every(option =>
      isRecord(option)
      && ['installments', 'amountCents', 'installmentCents', 'firstInstallmentCents', 'minBalanceCents',
        'minAvailableCents', 'savingsCutCents',
        'alreadyBrokenGoals', 'installmentsWithoutIncome', 'uncoveredCents', 'extraReserveCents'].every(key => isInt(option[key]))
      && isStringOrNull(option.reserveCoversUntil)
      && typeof option.lastMonth === 'string' && typeof option.minBalanceMonth === 'string'
      && typeof option.minAvailableMonth === 'string' && typeof option.usesReserve === 'boolean'
      && Array.isArray(option.brokenGoals) && option.brokenGoals.every(isBrokenGoal)
      && Array.isArray(option.months) && option.months.every(month =>
        isRecord(month) && typeof month.month === 'string' && isInt(month.surplusCents) && isInt(month.endBalanceCents)
        && isInt(month.availableCents)));
}

async function readJson<T>(response: Response, check: (value: unknown) => value is T, invalid: string): Promise<T> {
  const result: unknown = await response.json();
  if (!check(result)) {
    throw new ApiError(invalid);
  }
  return result;
}

/** Projeção de `months` meses a partir de `from` ("2026-12"). */
export async function fetchProjection(from: string, months: number, timeZone: string): Promise<Projection> {
  const search = new URLSearchParams({ from, months: String(months), timeZone });
  const response = await authorizedFetch(`${ANALYSIS}/projection?${search.toString()}`);
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar a projeção.');
  }
  return readJson(response, isProjection, 'A API retornou uma projeção inválida.');
}

export async function simulate(input: SimulationInput, timeZone: string): Promise<SimulationResult> {
  const response = await authorizedFetch(`${ANALYSIS}/simulation?${new URLSearchParams({ timeZone }).toString()}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível simular a compra.');
  }
  return readJson(response, isSimulation, 'A API retornou uma simulação inválida.');
}

function isStatistics(value: unknown): value is Statistics {
  return isRecord(value)
    && typeof value.month === 'string'
    && ['averageMonthlyExpense6Cents', 'averageMonths6', 'averageMonthlyExpense12Cents', 'averageMonths12',
      'averageMonthlyRevenue12Cents', 'yearToDateExpenseCents', 'previousYearExpenseCents',
      'reserveCents', 'averageMonthlyFixedExpense12Cents', 'essentialCategories',
      'averageMonthlyEssentialExpense6Cents'].every(key => isInt(value[key]))
    && isIntOrNull(value.averageSavingsRate12Percent)
    && isIntOrNull(value.fixedExpenseRate12Percent)
    && (value.essentialReserveMonths === null || typeof value.essentialReserveMonths === 'number')
    && typeof value.usesReserveAccounts === 'boolean'
    && (value.reserveMonths === null || typeof value.reserveMonths === 'number');
}

/** Indicadores em relação ao mês ("2026-12"): gasto médio, gasto no ano, reserva (ADR 0030), custo fixo e mínimo (ADR 0040). */
export async function fetchStatistics(month: string, timeZone: string): Promise<Statistics> {
  const response = await authorizedFetch(`/api/v1/statistics?${new URLSearchParams({ month, timeZone }).toString()}`);
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar os indicadores.');
  }
  return readJson(response, isStatistics, 'A API retornou indicadores inválidos.');
}
