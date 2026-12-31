import { ApiError, throwResponseError } from '../../../shared/api/ApiError';
import { browserTimeZone } from '../../../shared/lib/dateTime';
import { authorizedFetch } from '../../auth/api/authApi';
import { isAccountType } from '../../accounts/model/account';
import type { Movement, MovementPage, MovementQuery } from '../model/movement';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Lado preenchido: id, nome e tipo da conta; lado vazio: os três `null`. */
function side(value: Record<string, unknown>, prefix: string, filled: boolean): boolean {
  const id = value[`${prefix}Id`];
  const label = value[`${prefix}Label`];
  const type = value[`${prefix}Type`];
  return filled
    ? typeof id === 'string' && typeof label === 'string' && isAccountType(type)
    : id === null && label === null && type === null;
}

function isMovement(value: unknown): value is Movement {
  if (!isRecord(value)
    || typeof value.id !== 'string'
    || !Number.isInteger(value.amountCents)
    || typeof value.occurredAt !== 'string'
    || typeof value.timeZone !== 'string') {
    return false;
  }
  if (value.type === 'TRANSFERENCIA') {
    return (value.description === null || typeof value.description === 'string')
      && side(value, 'sourceAccount', true)
      && side(value, 'targetAccount', true)
      && side(value, 'account', false)
      // Só uma recarga tem categoria (ADR 0043).
      && ((value.categoryId === null && value.categoryLabel === null)
        || (typeof value.categoryId === 'string' && typeof value.categoryLabel === 'string'));
  }
  if (value.type === 'REEMBOLSO') {
    return typeof value.description === 'string'
      && side(value, 'account', true)
      && value.categoryId === null
      && value.categoryLabel === null
      && side(value, 'sourceAccount', false)
      && side(value, 'targetAccount', false);
  }
  return (value.type === 'ENTRADA' || value.type === 'SAIDA')
    && typeof value.description === 'string'
    && side(value, 'account', true)
    && typeof value.categoryId === 'string'
    && typeof value.categoryLabel === 'string'
    && side(value, 'sourceAccount', false)
    && side(value, 'targetAccount', false)
    && isInstallment(value.installment)
    && [value.refundedCents, value.purchaseRefundedCents, value.awaitingRefundCents].every(isOptionalInteger);
}

/** Os campos de reembolso (ADR 0042) faltam enquanto a API publicada é a anterior a eles. */
function isOptionalInteger(value: unknown): boolean {
  return value === undefined || Number.isInteger(value);
}

/** Parcela de uma compra no cartão, ou nada quando não é parcelada (ADR 0025). */
function isInstallment(value: unknown): boolean {
  return value === null || value === undefined || (isRecord(value)
    && Number.isInteger(value.number)
    && Number.isInteger(value.count)
    && Number.isInteger(value.totalAmountCents)
    && typeof value.purchasedAt === 'string');
}

function isMovementPage(value: unknown): value is MovementPage {
  return isRecord(value)
    && Array.isArray(value.items)
    && value.items.every(isMovement)
    && Number.isInteger(value.page)
    && Number.isInteger(value.size)
    && Number.isInteger(value.totalElements)
    && Number.isInteger(value.totalPages)
    && Number.isInteger(value.revenueCents)
    && Number.isInteger(value.expenseCents)
    && Number.isInteger(value.transfersCents)
    && isOptionalInteger(value.refundsCents);
}

/** Receitas, despesas, transferências e reembolsos numa só paginação (ADR 0021). */
export async function fetchMovements({ accountIds = [], timeZone = browserTimeZone(), ...query }: MovementQuery = {}): Promise<MovementPage> {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') {
      search.set(key, String(value));
    }
  }
  search.set('timeZone', timeZone);
  // A API recebe o parâmetro repetido, um por conta (ADR 0032).
  accountIds.forEach(id => search.append('accountId', id));
  const response = await authorizedFetch(`/api/v1/movements?${search.toString()}`);
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar as movimentações.');
  }
  const result: unknown = await response.json();
  if (!isMovementPage(result)) {
    throw new ApiError('A API retornou uma lista de movimentações inválida.');
  }
  return result;
}
