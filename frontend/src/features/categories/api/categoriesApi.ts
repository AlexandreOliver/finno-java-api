import { ApiError, throwResponseError } from '../../../shared/api/ApiError';
import { authorizedFetch } from '../../auth/api/authApi';
import type { ApiCategory, CreateCategoryInput } from '../model/category';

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

/*
 * Os erros de regra da API (409, 403) chegam no corpo padrão do Spring, sem a mensagem.
 * Por isso a mensagem de cada status fica aqui, conforme docs/Entities/Category.md.
 */

export async function createCategory(input: CreateCategoryInput): Promise<ApiCategory> {
  const response = await authorizedFetch('/api/v1/categories', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (response.status === 409) {
    throw new ApiError('Já existe uma categoria com esse nome.');
  }
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível criar a categoria.');
  }

  const result: unknown = await response.json();
  if (!isCategory(result)) {
    throw new ApiError('A API retornou uma categoria inválida.');
  }
  return result;
}

export async function deleteCategory(id: string): Promise<void> {
  const response = await authorizedFetch(`/api/v1/categories/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (response.status === 409) {
    throw new ApiError('A categoria está em uso. Mude ou exclua as transações dela antes.');
  }
  if (response.status === 403) {
    throw new ApiError('Categorias padrão não podem ser excluídas.');
  }
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível excluir a categoria.');
  }
}
