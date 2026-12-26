import { ApiError, throwResponseError } from '../../../shared/api/ApiError';
import { authorizedFetch } from '../../auth/api/authApi';
import { GOAL_KINDS, type Goal, type GoalChangeScope, type GoalKind, type GoalProgress, type SaveGoalInput, type UpdateGoalInput } from '../model/goal';

const BASE = '/api/v1/goals';
const STATUSES = ['WITHIN', 'AT_RISK', 'EXCEEDED', 'REACHED', 'ON_TRACK', 'BELOW'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

const intOrNull = (value: unknown) => value === null || Number.isInteger(value);

function hasGoalFields(value: Record<string, unknown>): boolean {
  return GOAL_KINDS.includes(value.type as GoalKind)
    && (value.categoryId === null || typeof value.categoryId === 'string')
    && (value.categoryLabel === null || typeof value.categoryLabel === 'string')
    && (value.period === 'MONTHLY' || value.period === 'YEARLY')
    && intOrNull(value.amountCents)
    && intOrNull(value.percent)
    && intOrNull(value.months);
}

function isGoal(value: unknown): value is Goal {
  return isRecord(value)
    && typeof value.id === 'string'
    && hasGoalFields(value)
    && typeof value.startsOn === 'string'
    && (value.endsOn === null || typeof value.endsOn === 'string');
}

function isProgress(value: unknown): value is GoalProgress {
  return isRecord(value)
    && typeof value.goalId === 'string'
    && hasGoalFields(value)
    && typeof value.periodStart === 'string'
    && typeof value.periodEnd === 'string'
    && Number.isInteger(value.realizedCents)
    && Number.isInteger(value.pendingCents)
    && Number.isInteger(value.targetCents)
    && intOrNull(value.baseCents)
    && typeof value.usesReserveAccounts === 'boolean'
    && typeof value.reserveComplete === 'boolean'
    && (value.estimatedCompletion === null || typeof value.estimatedCompletion === 'string')
    && STATUSES.includes(value.status as string);
}

async function readJson<T>(response: Response, check: (value: unknown) => value is T, invalid: string): Promise<T> {
  const result: unknown = await response.json();
  if (!check(result)) {
    throw new ApiError(invalid);
  }
  return result;
}

/** As metas que valem no mês ("2026-12"): as mensais nele, as anuais no ano dele. */
export async function fetchGoals(month: string): Promise<Goal[]> {
  const response = await authorizedFetch(`${BASE}?${new URLSearchParams({ month }).toString()}`);
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar as metas.');
  }
  return readJson(response, (value): value is Goal[] => Array.isArray(value) && value.every(isGoal), 'A API retornou metas inválidas.');
}

async function save(url: string, method: 'POST' | 'PUT', input: SaveGoalInput | UpdateGoalInput): Promise<Goal> {
  const response = await authorizedFetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível salvar a meta.');
  }
  return readJson(response, isGoal, 'A API retornou uma meta inválida.');
}

export const createGoal = (input: SaveGoalInput) => save(BASE, 'POST', input);
export const updateGoal = (id: string, input: UpdateGoalInput) => save(`${BASE}/${encodeURIComponent(id)}`, 'PUT', input);

/** Tira a meta só do mês, encerra a partir dele ou a exclui de vez (`ALL`). */
export async function deleteGoal(id: string, month: string, scope: GoalChangeScope): Promise<void> {
  const search = new URLSearchParams({ month, scope });
  const response = await authorizedFetch(`${BASE}/${encodeURIComponent(id)}?${search.toString()}`, { method: 'DELETE' });
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível excluir a meta.');
  }
}

/** Progresso das metas no mês ("2026-12"): as mensais no mês, as anuais no ano dele. */
export async function fetchGoalProgress(month: string, timeZone: string): Promise<GoalProgress[]> {
  const search = new URLSearchParams({ month, timeZone });
  const response = await authorizedFetch(`${BASE}/progress?${search.toString()}`);
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar o progresso das metas.');
  }
  return readJson(
    response,
    (value): value is GoalProgress[] => Array.isArray(value) && value.every(isProgress),
    'A API retornou um progresso de metas inválido.',
  );
}
