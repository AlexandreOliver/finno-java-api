import { isAccountType } from '../../accounts/model/account';
import { ApiError, throwResponseError } from '../../../shared/api/ApiError';
import { authorizedFetch } from '../../auth/api/authApi';
import type { AccountBalanceHistory, BalanceHistory, MonthlySummary, MonthTotals } from '../model/summary';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isMonthTotals(value: unknown): value is MonthTotals {
  return isRecord(value)
    && typeof value.month === 'string'
    && Number.isInteger(value.revenueCents)
    && Number.isInteger(value.expenseCents)
    && Number.isInteger(value.resultCents);
}

function isMonthlySummary(value: unknown): value is MonthlySummary {
  return isRecord(value)
    && isMonthTotals(value.month)
    && isMonthTotals(value.previousMonth)
    && Array.isArray(value.expensesByCategory)
    && value.expensesByCategory.every(item => isRecord(item)
      && typeof item.categoryId === 'string'
      && typeof item.categoryLabel === 'string'
      && Number.isInteger(item.amountCents))
    && Array.isArray(value.accounts)
    && value.accounts.every(item => isRecord(item)
      && typeof item.accountId === 'string'
      && typeof item.label === 'string'
      && isAccountType(item.type)
      && Number.isInteger(item.balanceCents)
      && Number.isInteger(item.changeCents));
}

function isBalanceHistory(value: unknown): value is BalanceHistory {
  return isRecord(value)
    && Number.isInteger(value.year)
    && Array.isArray(value.points)
    && value.points.every(point => isRecord(point)
      && typeof point.month === 'string'
      && ['balanceCents', 'availableCents', 'reserveCents', 'investedCents'].every(key => Number.isInteger(point[key]))
      && (point.receivableCents === undefined || Number.isInteger(point.receivableCents)));
}

function isAccountBalanceHistory(value: unknown): value is AccountBalanceHistory {
  return isRecord(value)
    && Number.isInteger(value.year)
    && Array.isArray(value.accounts)
    && value.accounts.every(account => isRecord(account)
      && typeof account.accountId === 'string'
      && typeof account.label === 'string'
      && isAccountType(account.type)
      && (account.institutionName === null || typeof account.institutionName === 'string')
      && typeof account.openedOn === 'string'
      && Array.isArray(account.points)
      && account.points.every(point => isRecord(point)
        && typeof point.month === 'string'
        && Number.isInteger(point.balanceCents)
        && Number.isInteger(point.revenueCents)
        && Number.isInteger(point.expenseCents)
        && (point.changeCents === undefined || Number.isInteger(point.changeCents))
        && Number.isInteger(point.transfersInCents)
        && Number.isInteger(point.transfersOutCents)));
}

/** @param month mês como "2026-12" */
export async function fetchMonthlySummary(month: string): Promise<MonthlySummary> {
  const response = await authorizedFetch(`/api/v1/summary/monthly?month=${encodeURIComponent(month)}`);
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar o resumo do mês.');
  }
  const result: unknown = await response.json();
  if (!isMonthlySummary(result)) {
    throw new ApiError('A API retornou um resumo do mês inválido.');
  }
  return result;
}

/** @param timeZone fuso IANA de quem consulta, para a API saber qual é o mês corrente */
export async function fetchBalanceHistory(year: number, timeZone: string): Promise<BalanceHistory> {
  const search = new URLSearchParams({ year: String(year), timeZone });
  const response = await authorizedFetch(`/api/v1/summary/balance-history?${search.toString()}`);
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar o histórico de saldo.');
  }
  const result: unknown = await response.json();
  if (!isBalanceHistory(result)) {
    throw new ApiError('A API retornou um histórico de saldo inválido.');
  }
  return result;
}

/** Saldo de cada conta no fim de cada mês do ano (ADR 0021). */
export async function fetchAccountBalanceHistory(year: number, timeZone: string): Promise<AccountBalanceHistory> {
  const search = new URLSearchParams({ year: String(year), timeZone });
  const response = await authorizedFetch(`/api/v1/summary/account-balance-history?${search.toString()}`);
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar o histórico das contas.');
  }
  const result: unknown = await response.json();
  if (!isAccountBalanceHistory(result)) {
    throw new ApiError('A API retornou um histórico das contas inválido.');
  }
  return result;
}
