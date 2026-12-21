import { ApiError, throwResponseError } from '../../../shared/api/ApiError';
import { authorizedFetch } from '../../auth/api/authApi';
import type { SaveTransferInput, Transfer } from '../model/transfer';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isAccountType(value: unknown): boolean {
  return value === 'CASH' || value === 'BANK';
}

function isTransfer(value: unknown): value is Transfer {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.sourceAccountId === 'string'
    && typeof value.sourceAccountLabel === 'string'
    && isAccountType(value.sourceAccountType)
    && typeof value.targetAccountId === 'string'
    && typeof value.targetAccountLabel === 'string'
    && isAccountType(value.targetAccountType)
    && Number.isInteger(value.amountCents)
    && (typeof value.description === 'string' || value.description === null)
    && typeof value.executedAt === 'string'
    && typeof value.timeZone === 'string';
}

export async function fetchTransfers(): Promise<Transfer[]> {
  const response = await authorizedFetch('/api/v1/transfers');
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar as transferências.');
  }

  const result: unknown = await response.json();
  if (!Array.isArray(result) || !result.every(isTransfer)) {
    throw new ApiError('A API retornou uma lista de transferências inválida.');
  }
  return result;
}

export async function createTransfer(input: SaveTransferInput): Promise<Transfer> {
  const response = await authorizedFetch('/api/v1/transfers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível registrar a transferência.');
  }

  const result: unknown = await response.json();
  if (!isTransfer(result)) {
    throw new ApiError('A API retornou uma transferência inválida.');
  }
  return result;
}

export async function deleteTransfer(id: string): Promise<void> {
  const response = await authorizedFetch(`/api/v1/transfers/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    await throwResponseError(response, 'Não foi possível excluir a transferência.');
  }
}
