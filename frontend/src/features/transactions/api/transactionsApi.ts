import { ApiError, throwResponseError } from '../../../shared/api/ApiError';
import { authorizedFetch } from '../../auth/api/authApi';
import type { Transaction } from '../model/transaction';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isTransaction(value: unknown): value is Transaction {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.description === 'string'
    && (value.type === 'SAIDA' || value.type === 'ENTRADA')
    && typeof value.amount === 'number'
    && typeof value.paidAt === 'string'
    && typeof value.accountId === 'string'
    && typeof value.accountLabel === 'string'
    && (value.accountType === 'CASH' || value.accountType === 'BANK')
    && typeof value.categoryId === 'string'
    && typeof value.categoryLabel === 'string';
}

export async function fetchTransactions(from: string, to: string): Promise<Transaction[]> {
  const search = new URLSearchParams({ from, to });
  const response = await authorizedFetch(`/api/v1/transactions?${search.toString()}`);
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar as transações.');
  }

  const result: unknown = await response.json();
  if (!Array.isArray(result) || !result.every(isTransaction)) {
    throw new ApiError('A API retornou uma lista de transações inválida.');
  }
  return result;
}
