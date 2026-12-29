import { ApiError, throwResponseError } from '../../../shared/api/ApiError';
import { authorizedFetch } from '../../auth/api/authApi';
import type { Loan, RepaymentInput, SaveLoanInput, WriteOffInput } from '../model/loan';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isLoan(value: unknown): value is Loan {
  return isRecord(value)
    && ['id', 'person', 'lentAt', 'timeZone', 'accountId', 'accountLabel'].every(key => typeof value[key] === 'string')
    && (value.description === null || typeof value.description === 'string')
    && Number.isInteger(value.amountCents)
    && Number.isInteger(value.outstandingCents)
    && Array.isArray(value.settlements)
    && value.settlements.every(item => isRecord(item)
      && typeof item.id === 'string'
      && (item.type === 'REPAYMENT' || item.type === 'WRITE_OFF')
      && Number.isInteger(item.amountCents)
      && typeof item.occurredAt === 'string'
      && typeof item.label === 'string');
}

/** Todos os empréstimos, em aberto e quitados, dos mais recentes para os mais antigos (ADR 0041). */
export async function fetchLoans(): Promise<Loan[]> {
  const response = await authorizedFetch('/api/v1/loans');
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar os empréstimos.');
  }
  const result: unknown = await response.json();
  if (!Array.isArray(result) || !result.every(isLoan)) {
    throw new ApiError('A API retornou empréstimos inválidos.');
  }
  return result;
}

async function post(path: string, body: unknown, fallback: string): Promise<void> {
  const response = await authorizedFetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    await throwResponseError(response, fallback);
  }
}

export function createLoan(input: SaveLoanInput): Promise<void> {
  return post('/api/v1/loans', input, 'Não foi possível registrar o empréstimo.');
}

export function repayLoan(id: string, input: RepaymentInput): Promise<void> {
  return post(`/api/v1/loans/${encodeURIComponent(id)}/repayments`, input, 'Não foi possível registrar a devolução.');
}

export function writeOffLoan(id: string, input: WriteOffInput): Promise<void> {
  return post(`/api/v1/loans/${encodeURIComponent(id)}/write-offs`, input, 'Não foi possível dar baixa no empréstimo.');
}
