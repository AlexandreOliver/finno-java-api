import { ApiError, throwResponseError } from '../../../shared/api/ApiError';
import { authorizedFetch } from '../../auth/api/authApi';
import type { Goal, GoalProgress, SaveGoalInput } from '../model/goal';

const BASE = '/api/v1/goals';
const STATUSES = ['WITHIN', 'AT_RISK', 'EXCEEDED', 'REACHED', 'ON_TRACK', 'BELOW'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function hasGoalFields(value: Record<string, unknown>): boolean {
  return (value.type === 'ENTRADA' || value.type === 'SAIDA')
    && (value.categoryId === null || typeof value.categoryId === 'string')
    && (value.categoryLabel === null || typeof value.categoryLabel === 'string')
    && (value.period === 'MONTHLY' || value.period === 'YEARLY')
    && Number.isInteger(value.amountCents);
}

function isGoal(value: unknown): value is Goal {
  return isRecord(value) && typeof value.id === 'string' && hasGoalFields(value);
}

function isProgress(value: unknown): value is GoalProgress {
  return isRecord(value)
    && typeof value.goalId === 'string'
    && hasGoalFields(value)
    && typeof value.periodStart === 'string'
    && typeof value.periodEnd === 'string'
    && Number.isInteger(value.realizedCents)
    && Number.isInteger(value.pendingCents)
    && STATUSES.includes(value.status as string);
}

async function readJson<T>(response: Response, check: (value: unknown) => value is T, invalid: string): Promise<T> {
  const result: unknown = await response.json();
  if (!check(result)) {
    throw new ApiError(invalid);
  }
  return result;
}

export async function fetchGoals(): Promise<Goal[]> {
  const response = await authorizedFetch(BASE);
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar as metas.');
  }
  return readJson(response, (value): value is Goal[] => Array.isArray(value) && value.every(isGoal), 'A API retornou metas inválidas.');
}

async function save(url: string, method: 'POST' | 'PUT', input: SaveGoalInput): Promise<Goal> {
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
export const updateGoal = (id: string, input: SaveGoalInput) => save(`${BASE}/${encodeURIComponent(id)}`, 'PUT', input);

export async function deleteGoal(id: string): Promise<void> {
  const response = await authorizedFetch(`${BASE}/${encodeURIComponent(id)}`, { method: 'DELETE' });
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
