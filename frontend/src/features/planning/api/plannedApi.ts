import { ApiError, throwResponseError } from '../../../shared/api/ApiError';
import { isAccountType } from '../../accounts/model/account';
import { authorizedFetch } from '../../auth/api/authApi';
import type { SaveTransactionInput } from '../../transactions/model/transaction';
import type { PlannedItem, PlannedOccurrence, SavePlannedItemInput } from '../model/planned';

const BASE = '/api/v1/planned-items';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

const isFrequency = (value: unknown) => value === 'ONCE' || value === 'MONTHLY' || value === 'YEARLY';
const isType = (value: unknown) => value === 'ENTRADA' || value === 'SAIDA';

/** Campos comuns ao planejado e às ocorrências. */
function hasItemFields(value: Record<string, unknown>): boolean {
  return typeof value.description === 'string'
    && isType(value.type)
    && Number.isInteger(value.amountCents)
    && typeof value.accountId === 'string'
    && typeof value.accountLabel === 'string'
    && isAccountType(value.accountType)
    && typeof value.categoryId === 'string'
    && typeof value.categoryLabel === 'string'
    && isFrequency(value.frequency)
    && Number.isInteger(value.installments);
}

function isPlannedItem(value: unknown): value is PlannedItem {
  return isRecord(value)
    && typeof value.id === 'string'
    && hasItemFields(value)
    && typeof value.startsOn === 'string'
    && (value.endsOn === null || typeof value.endsOn === 'string')
    && typeof value.includePast === 'boolean';
}

function isOccurrence(value: unknown): value is PlannedOccurrence {
  return isRecord(value)
    && typeof value.plannedItemId === 'string'
    && typeof value.dueOn === 'string'
    && hasItemFields(value)
    && (value.status === 'PENDING' || value.status === 'REALIZED' || value.status === 'SKIPPED')
    && typeof value.overdue === 'boolean'
    && (value.movementId === null || typeof value.movementId === 'string')
    && (value.realizedAmountCents === null || Number.isInteger(value.realizedAmountCents));
}

async function readJson<T>(response: Response, check: (value: unknown) => value is T, invalid: string): Promise<T> {
  const result: unknown = await response.json();
  if (!check(result)) {
    throw new ApiError(invalid);
  }
  return result;
}

const isItemList = (value: unknown): value is PlannedItem[] => Array.isArray(value) && value.every(isPlannedItem);
const isOccurrenceList = (value: unknown): value is PlannedOccurrence[] => Array.isArray(value) && value.every(isOccurrence);

export async function fetchPlannedItems(): Promise<PlannedItem[]> {
  const response = await authorizedFetch(BASE);
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar os planejados.');
  }
  return readJson(response, isItemList, 'A API retornou uma lista de planejados inválida.');
}

export async function createPlannedItem(input: SavePlannedItemInput): Promise<PlannedItem> {
  const response = await authorizedFetch(BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível criar o planejado.');
  }
  return readJson(response, isPlannedItem, 'A API retornou um planejado inválido.');
}

export async function updatePlannedItem(id: string, input: SavePlannedItemInput): Promise<PlannedItem> {
  const response = await authorizedFetch(`${BASE}/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível salvar o planejado.');
  }
  return readJson(response, isPlannedItem, 'A API retornou um planejado inválido.');
}

export async function deletePlannedItem(id: string): Promise<void> {
  const response = await authorizedFetch(`${BASE}/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível excluir o planejado.');
  }
}

/** Ocorrências de todos os planejados entre dois meses ("2026-12"), inclusive. */
export async function fetchOccurrences(from: string, to: string, timeZone: string): Promise<PlannedOccurrence[]> {
  const search = new URLSearchParams({ from, to, timeZone });
  const response = await authorizedFetch(`${BASE}/occurrences?${search.toString()}`);
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar as ocorrências dos planejados.');
  }
  return readJson(response, isOccurrenceList, 'A API retornou ocorrências inválidas.');
}

const occurrencePath = (occurrence: Pick<PlannedOccurrence, 'plannedItemId' | 'dueOn'>) =>
  `${BASE}/${encodeURIComponent(occurrence.plannedItemId)}/occurrences/${occurrence.dueOn}`;

/** Lança a ocorrência: cria a receita ou despesa com os dados informados. */
export async function realizeOccurrence(
  occurrence: Pick<PlannedOccurrence, 'plannedItemId' | 'dueOn'>,
  input: SaveTransactionInput,
): Promise<PlannedOccurrence> {
  const response = await authorizedFetch(`${occurrencePath(occurrence)}/realize`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível lançar o planejado.');
  }
  return readJson(response, isOccurrence, 'A API retornou uma ocorrência inválida.');
}

export async function skipOccurrence(
  occurrence: Pick<PlannedOccurrence, 'plannedItemId' | 'dueOn'>,
  timeZone: string,
): Promise<PlannedOccurrence> {
  const search = new URLSearchParams({ timeZone });
  const response = await authorizedFetch(`${occurrencePath(occurrence)}/skip?${search.toString()}`, { method: 'POST' });
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível pular a ocorrência.');
  }
  return readJson(response, isOccurrence, 'A API retornou uma ocorrência inválida.');
}

/** Desfaz o pulo: a ocorrência volta a ficar pendente. */
export async function reopenOccurrence(occurrence: Pick<PlannedOccurrence, 'plannedItemId' | 'dueOn'>): Promise<void> {
  const response = await authorizedFetch(occurrencePath(occurrence), { method: 'DELETE' });
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível desfazer o pulo.');
  }
}
