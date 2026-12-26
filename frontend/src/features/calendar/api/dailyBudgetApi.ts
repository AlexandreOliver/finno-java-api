import { ApiError, throwResponseError } from '../../../shared/api/ApiError';
import { authorizedFetch } from '../../auth/api/authApi';
import type { DailyBudget } from '../model/dailyBudget';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

const isInt = (value: unknown) => Number.isInteger(value);
const isIntOrNull = (value: unknown) => value === null || Number.isInteger(value);

function isEntry(value: unknown): boolean {
  return isRecord(value)
    && ['INCOME', 'DAILY', 'COMMITTED', 'OUTSIDE_INCOME', 'OUTSIDE_EXPENSE'].includes(value.kind as string)
    && typeof value.description === 'string'
    && typeof value.categoryLabel === 'string'
    && typeof value.pending === 'boolean'
    && ['amountCents', 'installment', 'installments'].every(key => isInt(value[key]));
}

function isDay(value: unknown): boolean {
  return isRecord(value)
    && typeof value.date === 'string'
    && ['limitCents', 'spentCents', 'committedCents'].every(key => isInt(value[key]))
    && Array.isArray(value.entries) && value.entries.every(isEntry);
}

function isDailyBudget(value: unknown): value is DailyBudget {
  return isRecord(value)
    && typeof value.month === 'string'
    && typeof value.today === 'string'
    && typeof value.hasSavingsGoal === 'boolean'
    && ['incomeCents', 'savingsCents', 'committedCents', 'freeCents', 'baseLimitCents', 'averageIncomeCents'].every(key => isInt(value[key]))
    && ['savingsPercent', 'averageSpentCents', 'projectedSavingsCents'].every(key => isIntOrNull(value[key]))
    && Array.isArray(value.days) && value.days.length > 0 && value.days.every(isDay);
}

/** O calendário de um mês ("2026-12"): limite, gasto e lançamentos de cada dia (ADR 0036). */
export async function fetchDailyBudget(month: string, timeZone: string): Promise<DailyBudget> {
  const search = new URLSearchParams({ month, timeZone });
  const response = await authorizedFetch(`/api/v1/daily-budget?${search.toString()}`);
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar o calendário.');
  }
  const result: unknown = await response.json();
  if (!isDailyBudget(result)) {
    throw new ApiError('A API retornou um calendário inválido.');
  }
  return result;
}
