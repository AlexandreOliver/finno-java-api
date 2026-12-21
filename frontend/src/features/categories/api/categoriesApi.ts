import { ApiError, throwResponseError } from '../../../shared/api/ApiError';
import { authorizedFetch } from '../../auth/api/authApi';
import type { ApiCategory } from '../model/category';

function isCategory(value: unknown): value is ApiCategory {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return typeof record.id === 'string'
    && typeof record.label === 'string'
    && typeof record.description === 'string'
    && (record.appliesTo === 'ENTRADA' || record.appliesTo === 'SAIDA')
    && typeof record.custom === 'boolean';
}

export async function fetchCategories(): Promise<ApiCategory[]> {
  const response = await authorizedFetch('/api/v1/categories');
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar as categorias.');
  }

  const result: unknown = await response.json();
  if (!Array.isArray(result) || !result.every(isCategory)) {
    throw new ApiError('A API retornou uma lista de categorias inválida.');
  }
  return result;
}
