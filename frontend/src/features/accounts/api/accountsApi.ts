import { ApiError, throwResponseError } from '../../../shared/api/ApiError';
import { authorizedFetch } from '../../auth/api/authApi';
import type { Account, CreateAccountInput, UpdateAccountInput } from '../model/account';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isAccount(value: unknown): value is Account {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.label === 'string'
    && (value.type === 'CASH' || value.type === 'BANK')
    && (typeof value.institutionName === 'string' || value.institutionName === null)
    && Number.isInteger(value.balanceCents)
    && Number.isInteger(value.openingBalanceCents)
    && typeof value.openedOn === 'string';
}

export async function fetchAccounts(): Promise<Account[]> {
  const response = await authorizedFetch('/api/v1/accounts');
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar suas contas.');
  }

  const result: unknown = await response.json();
  if (!Array.isArray(result) || !result.every(isAccount)) {
    throw new ApiError('A API retornou uma lista de contas inválida.');
  }
  return result;
}

export async function createAccount(input: CreateAccountInput): Promise<Account> {
  const response = await authorizedFetch('/api/v1/accounts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível cadastrar esta conta.');
  }

  const result: unknown = await response.json();
  if (!isAccount(result)) {
    throw new ApiError('A API retornou uma conta inválida.');
  }
  return result;
}

export async function updateAccount(id: string, input: UpdateAccountInput): Promise<Account> {
  const response = await authorizedFetch(`/api/v1/accounts/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível salvar esta conta.');
  }

  const result: unknown = await response.json();
  if (!isAccount(result)) {
    throw new ApiError('A API retornou uma conta inválida.');
  }
  return result;
}

/** Só funciona com saldo zero e sem movimentações nem transferências; senão a API responde 409. */
export async function deleteAccount(id: string): Promise<void> {
  const response = await authorizedFetch(`/api/v1/accounts/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!response.ok) {
    await throwResponseError(response, 'Não foi possível excluir esta conta. Ela precisa estar com saldo zero e sem lançamentos.');
  }
}
