import { ApiError, throwResponseError } from '../../../shared/api/ApiError';
import { authorizedFetch } from '../../auth/api/authApi';
import { isAccountType, type Account, type CardInvoices, type CreateAccountInput, type UpdateAccountInput } from '../model/account';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isAccount(value: unknown): value is Account {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.label === 'string'
    && isAccountType(value.type)
    && (typeof value.institutionName === 'string' || value.institutionName === null)
    && Number.isInteger(value.balanceCents)
    && Number.isInteger(value.upcomingCents)
    && Number.isInteger(value.openingBalanceCents)
    && typeof value.openedOn === 'string'
    && (value.closingDay === null || Number.isInteger(value.closingDay))
    && (value.dueDay === null || Number.isInteger(value.dueDay))
    && typeof value.emergencyReserve === 'boolean'
    && typeof value.countsAsAvailable === 'boolean'
    && [undefined, 'AVAILABLE', 'NET_WORTH_ONLY', 'OUTSIDE'].includes(value.wealthTreatment as string | undefined);
}

function isCardInvoices(value: unknown): value is CardInvoices {
  return isRecord(value)
    && typeof value.accountId === 'string'
    && Number.isInteger(value.closingDay)
    && Number.isInteger(value.dueDay)
    && Array.isArray(value.invoices)
    && value.invoices.every(invoice => isRecord(invoice)
      && typeof invoice.month === 'string'
      && typeof invoice.closingOn === 'string'
      && typeof invoice.dueOn === 'string'
      && ['OPEN', 'FUTURE', 'CLOSED', 'OVERDUE', 'PAID'].includes(String(invoice.status))
      && Number.isInteger(invoice.totalCents)
      && Number.isInteger(invoice.paidCents)
      && Array.isArray(invoice.items)
      && invoice.items.every(item => isRecord(item)
        && (item.movementId === null || typeof item.movementId === 'string')
        && typeof item.description === 'string'
        && (item.categoryLabel === null || typeof item.categoryLabel === 'string')
        && typeof item.occurredAt === 'string'
        && Number.isInteger(item.amountCents)
        && Number.isInteger(item.installmentNumber)
        && Number.isInteger(item.installmentCount)));
}

/** Faturas de um cartão, calculadas pela API a partir das parcelas e dos pagamentos (ADR 0025). */
export async function fetchCardInvoices(accountId: string, timeZone: string): Promise<CardInvoices> {
  const search = new URLSearchParams({ timeZone });
  const response = await authorizedFetch(`/api/v1/accounts/${encodeURIComponent(accountId)}/invoices?${search.toString()}`);
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar as faturas do cartão.');
  }
  const result: unknown = await response.json();
  if (!isCardInvoices(result)) {
    throw new ApiError('A API retornou faturas inválidas.');
  }
  return result;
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
