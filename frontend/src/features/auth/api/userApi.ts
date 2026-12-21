import { ApiError, throwResponseError } from '../../../shared/api/ApiError';
import type { CurrentUser } from '../model/currentUser';
import { authorizedFetch } from './authApi';

function isCurrentUser(value: unknown): value is CurrentUser {
  return typeof value === 'object'
    && value !== null
    && typeof (value as Record<string, unknown>).id === 'string'
    && typeof (value as Record<string, unknown>).name === 'string'
    && typeof (value as Record<string, unknown>).email === 'string';
}

/** Quem está logado. Usa o access token atual e, se ele expirou, renova uma vez. */
export async function fetchCurrentUser(): Promise<CurrentUser> {
  const response = await authorizedFetch('/api/v1/users/me');
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar seus dados.');
  }

  const result: unknown = await response.json();
  if (!isCurrentUser(result)) {
    throw new ApiError('A API retornou dados de usuário inválidos.');
  }
  return result;
}
