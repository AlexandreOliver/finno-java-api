import { ApiError, throwResponseError } from '../../../shared/api/ApiError';
import { authorizedFetch } from '../../auth/api/authApi';
import type { SaveTransactionInput, Transaction, TransactionPage, TransactionQuery } from '../model/transaction';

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
    && (value.accountType === 'CASH' || value.accountType === 'BANK')
    && typeof value.categoryId === 'string'
    && typeof value.categoryLabel === 'string';
}

function isTransactionPage(value: unknown): value is TransactionPage {
  return isRecord(value)
    && Array.isArray(value.items)
    && value.items.every(isTransaction)
    && Number.isInteger(value.page)
    && Number.isInteger(value.size)
    && Number.isInteger(value.totalElements)
    && Number.isInteger(value.totalPages)
    && Number.isInteger(value.revenueCents)
    && Number.isInteger(value.expenseCents);
}

export async function fetchTransactions(query: TransactionQuery = {}): Promise<TransactionPage> {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') {
      search.set(key, String(value));
    }
  }
  const suffix = search.size > 0 ? `?${search.toString()}` : '';
  const response = await authorizedFetch(`/api/v1/transactions${suffix}`);
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar as transações.');
  }

  const result: unknown = await response.json();
  if (!isTransactionPage(result)) {
    throw new ApiError('A API retornou uma lista de transações inválida.');
  }
  return result;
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
