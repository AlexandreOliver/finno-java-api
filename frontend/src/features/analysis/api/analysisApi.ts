import { ApiError, throwResponseError } from '../../../shared/api/ApiError';
import { authorizedFetch } from '../../auth/api/authApi';
import {
  CRITERION_KINDS,
  type Criterion,
  type Projection,
  type SaveCriterionInput,
  type SimulationInput,
  type SimulationResult,
  type Statistics,
} from '../model/analysis';

const CRITERIA = '/api/v1/criteria';
const ANALYSIS = '/api/v1/analysis';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

const isInt = (value: unknown) => Number.isInteger(value);
const isIntOrNull = (value: unknown) => value === null || Number.isInteger(value);
const isStringOrNull = (value: unknown) => value === null || typeof value === 'string';
const isKind = (value: unknown) => CRITERION_KINDS.includes(value as Criterion['kind']);

function isCriterion(value: unknown): value is Criterion {
  return isRecord(value)
    && typeof value.id === 'string'
    && isKind(value.kind)
    && typeof value.required === 'boolean'
    && isIntOrNull(value.amountCents)
    && isIntOrNull(value.percent)
    && isIntOrNull(value.months)
    && isStringOrNull(value.accountId)
    && isStringOrNull(value.accountLabel);
}

function isItem(value: unknown): boolean {
  return isRecord(value) && isStringOrNull(value.label) && isInt(value.actualCents) && isInt(value.limitCents)
    && typeof value.passed === 'boolean';
}

function isCheck(value: unknown): boolean {
  return isRecord(value) && typeof value.criterionId === 'string' && isKind(value.kind) && typeof value.required === 'boolean'
    && typeof value.passed === 'boolean' && Array.isArray(value.items) && value.items.every(isItem);
}

function isProjection(value: unknown): value is Projection {
  return isRecord(value) && typeof value.today === 'string' && Array.isArray(value.months) && value.months.every(month =>
    isRecord(month) && typeof month.month === 'string'
    && ['revenueCents', 'expenseCents', 'surplusCents', 'installmentsCents', 'endBalanceCents',
      'availableCents', 'reserveCents', 'investedCents', 'plannedSavingsCents', 'missingSavingsCents'].every(key => isInt(month[key]))
    && Array.isArray(month.checks) && month.checks.every(isCheck));
}

function isFailure(value: unknown): boolean {
  return isRecord(value) && typeof value.month === 'string' && typeof value.criterionId === 'string' && isKind(value.kind)
    && typeof value.required === 'boolean' && isStringOrNull(value.label) && isInt(value.actualCents) && isInt(value.limitCents);
}

function isSimulation(value: unknown): value is SimulationResult {
  return isRecord(value) && typeof value.fromMonth === 'string' && typeof value.toMonth === 'string'
    && isIntOrNull(value.recommendedInstallments) && Array.isArray(value.options) && value.options.every(option =>
      isRecord(option)
      && ['installments', 'amountCents', 'installmentCents', 'firstInstallmentCents', 'minBalanceCents',
        'minAvailableCents', 'savingsCutCents',
        'newRequiredFailures', 'newDesirableFailures', 'existingFailures'].every(key => isInt(option[key]))
      && typeof option.lastMonth === 'string' && typeof option.minBalanceMonth === 'string'
      && typeof option.minAvailableMonth === 'string' && typeof option.usesReserve === 'boolean'
      && typeof option.passesRequired === 'boolean'
      && Array.isArray(option.failures) && option.failures.every(isFailure)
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

export async function fetchCriteria(): Promise<Criterion[]> {
  const response = await authorizedFetch(CRITERIA);
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar os critérios.');
  }
  return readJson(response, (value): value is Criterion[] => Array.isArray(value) && value.every(isCriterion), 'A API retornou critérios inválidos.');
}

async function saveCriterion(url: string, method: 'POST' | 'PUT', input: SaveCriterionInput): Promise<Criterion> {
  const response = await authorizedFetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível salvar o critério.');
  }
  return readJson(response, isCriterion, 'A API retornou um critério inválido.');
}

export const createCriterion = (input: SaveCriterionInput) => saveCriterion(CRITERIA, 'POST', input);
export const updateCriterion = (id: string, input: SaveCriterionInput) => saveCriterion(`${CRITERIA}/${encodeURIComponent(id)}`, 'PUT', input);

export async function deleteCriterion(id: string): Promise<void> {
  const response = await authorizedFetch(`${CRITERIA}/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível excluir o critério.');
  }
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
      'averageMonthlyRevenue12Cents', 'last12MonthsExpenseCents', 'yearToDateExpenseCents', 'previousYearExpenseCents',
      'reserveCents'].every(key => isInt(value[key]))
    && isIntOrNull(value.averageSavingsRate12Percent)
    && typeof value.usesReserveAccounts === 'boolean'
    && (value.reserveMonths === null || typeof value.reserveMonths === 'number');
}

/** Indicadores em relação ao mês ("2026-12"): gasto médio, gasto no ano, reserva (ADR 0030). */
export async function fetchStatistics(month: string, timeZone: string): Promise<Statistics> {
  const response = await authorizedFetch(`/api/v1/statistics?${new URLSearchParams({ month, timeZone }).toString()}`);
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar os indicadores.');
  }
  return readJson(response, isStatistics, 'A API retornou indicadores inválidos.');
}
