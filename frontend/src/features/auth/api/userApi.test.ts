import { afterEach, describe, expect, test, vi } from 'vitest';
import { fetchCurrentUser } from './userApi';

vi.mock('./authApi', () => ({ authorizedFetch: vi.fn() }));
const { authorizedFetch } = await import('./authApi');
const authorizedFetchMock = vi.mocked(authorizedFetch);

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body } as Response;
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('fetchCurrentUser', () => {
  test('devolve id, nome e e-mail de quem está logado', async () => {
    authorizedFetchMock.mockResolvedValue(jsonResponse({ id: 'u1', name: 'Ana', email: 'ana@example.com' }));

    await expect(fetchCurrentUser()).resolves.toEqual({ id: 'u1', name: 'Ana', email: 'ana@example.com' });
    expect(authorizedFetchMock).toHaveBeenCalledWith('/api/v1/users/me');
  });

  test('recusa uma resposta sem nome', async () => {
    authorizedFetchMock.mockResolvedValue(jsonResponse({ id: 'u1', email: 'ana@example.com' }));

    await expect(fetchCurrentUser()).rejects.toThrow('A API retornou dados de usuário inválidos.');
  });

  test('propaga o erro da API', async () => {
    authorizedFetchMock.mockResolvedValue(jsonResponse({ message: 'Sessão expirada' }, 401));

    await expect(fetchCurrentUser()).rejects.toThrow();
  });
});
