import { ApiError, throwResponseError } from '../../../shared/api/ApiError';
import { authorizedFetch } from '../../auth/api/authApi';
import { isAccountType } from '../../accounts/model/account';
import type { SaveTransactionInput, Transaction } from '../model/transaction';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isTransaction(value: unknown): value is Transaction {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.description === 'string'
    && (value.type === 'SAIDA' || value.type === 'ENTRADA')
    && Number.isInteger(value.amountCents)
    && typeof value.paidAt === 'string'
    && typeof value.timeZone === 'string'
    && typeof value.accountId === 'string'
    && typeof value.accountLabel === 'string'
    && isAccountType(value.accountType)
    && typeof value.categoryId === 'string'
    && typeof value.categoryLabel === 'string'
    && Number.isInteger(value.installments);
}

async function saveTransaction(path: string, method: 'POST' | 'PUT', input: SaveTransactionInput): Promise<Transaction> {
  const response = await authorizedFetch(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível salvar a movimentação.');
  }

  const result: unknown = await response.json();
  if (!isTransaction(result)) {
    throw new ApiError('A API retornou uma movimentação inválida.');
  }
  return result;
}

export function createTransaction(input: SaveTransactionInput): Promise<Transaction> {
  return saveTransaction('/api/v1/transactions', 'POST', input);
}

export function updateTransaction(id: string, input: SaveTransactionInput): Promise<Transaction> {
  return saveTransaction(`/api/v1/transactions/${encodeURIComponent(id)}`, 'PUT', input);
}

export async function deleteTransaction(id: string): Promise<void> {
  const response = await authorizedFetch(`/api/v1/transactions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    await throwResponseError(response, 'Não foi possível excluir a movimentação.');
  }
}

/** Troca a categoria de várias receitas ou despesas do mesmo tipo; ou todas mudam, ou nenhuma (ADR 0035). */
export async function changeTransactionsCategory(transactionIds: string[], categoryId: string): Promise<void> {
  const response = await authorizedFetch('/api/v1/transactions/category', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transactionIds, categoryId }),
  });
  if (!response.ok) {
    await throwResponseError(response, 'Não foi possível trocar a categoria.');
  }
}
