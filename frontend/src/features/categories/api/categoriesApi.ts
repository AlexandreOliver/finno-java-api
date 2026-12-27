import { ApiError, throwResponseError } from '../../../shared/api/ApiError';
import { authorizedFetch } from '../../auth/api/authApi';
import type { ApiCategory, CreateCategoryInput } from '../model/category';
import type { CategoryStatistics } from '../model/categoryStatistics';
import type { TransactionType } from '../../finance/model';

/** Sem `essential`, a resposta é da versão anterior da API, no meio de uma publicação: conta como não essencial. */
type CategoryPayload = Omit<ApiCategory, 'essential'> & { essential?: boolean };

const toCategory = (payload: CategoryPayload): ApiCategory => ({ ...payload, essential: payload.essential === true });

function isCategory(value: unknown): value is CategoryPayload {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return typeof record.id === 'string'
    && typeof record.label === 'string'
    && typeof record.description === 'string'
    && (record.appliesTo === 'ENTRADA' || record.appliesTo === 'SAIDA')
    && typeof record.custom === 'boolean'
    && (record.essential === undefined || typeof record.essential === 'boolean');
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
  return result.map(toCategory);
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
  return toCategory(result);
}

/** Marca ou desmarca a categoria de despesa como essencial (ADR 0040). */
export async function setCategoryEssential(id: string, essential: boolean): Promise<void> {
  const response = await authorizedFetch(`/api/v1/categories/${encodeURIComponent(id)}/essential`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ essential }),
  });
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível mudar a categoria.');
  }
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

function isStatistics(value: unknown): value is CategoryStatistics {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return Number.isInteger(record.year)
    && (record.type === 'ENTRADA' || record.type === 'SAIDA')
    && typeof record.currentMonth === 'string'
    && (record.firstMonth === null || typeof record.firstMonth === 'string')
    && Array.isArray(record.categories)
    && record.categories.every(item => typeof item === 'object' && item !== null
      && typeof (item as Record<string, unknown>).categoryId === 'string'
      && typeof (item as Record<string, unknown>).categoryLabel === 'string'
      && Array.isArray((item as Record<string, unknown>).months)
      && ((item as Record<string, unknown>).months as unknown[]).length === 24
      && ((item as Record<string, unknown>).months as unknown[]).every(Number.isInteger));
}

/** Somas mês a mês de cada categoria no ano e no anterior (ADR 0031). */
export async function fetchCategoryStatistics(year: number, type: TransactionType, timeZone: string): Promise<CategoryStatistics> {
  const search = new URLSearchParams({ year: String(year), type, timeZone });
  const response = await authorizedFetch(`/api/v1/statistics/categories?${search.toString()}`);
  if (!response.ok) {
    return throwResponseError(response, 'Não foi possível carregar os números das categorias.');
  }
  const result: unknown = await response.json();
  if (!isStatistics(result)) {
    throw new ApiError('A API retornou números de categorias inválidos.');
  }
  return result;
}
