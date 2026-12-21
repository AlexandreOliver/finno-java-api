import { afterEach, describe, expect, test, vi } from 'vitest';
import { fetchTransactions } from './transactionsApi';

vi.mock('../../auth/api/authApi', () => ({ authorizedFetch: vi.fn() }));
const { authorizedFetch } = await import('../../auth/api/authApi');
const authorizedFetchMock = vi.mocked(authorizedFetch);

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body } as Response;
}

const page = {
  items: [{
    id: 't1',
    description: 'Mercado',
    type: 'SAIDA',
    amountCents: 42350,
    paidAt: '2026-12-20T14:35',
    timeZone: 'America/Sao_Paulo',
    accountId: 'a1',
    accountLabel: 'Conta principal',
    accountType: 'BANK',
    categoryId: 'c1',
    categoryLabel: 'Alimentação',
  }],
  page: 1,
  size: 20,
  totalElements: 21,
  totalPages: 2,
  revenueCents: 0,
  expenseCents: 42350,
};

afterEach(() => {
  vi.clearAllMocks();
});

describe('fetchTransactions', () => {
  test('envia só os filtros informados e devolve a página', async () => {
    authorizedFetchMock.mockResolvedValue(jsonResponse(page));

    const result = await fetchTransactions({ type: 'SAIDA', q: 'mercado', accountId: undefined, page: 1, size: 20 });

    expect(authorizedFetchMock).toHaveBeenCalledWith('/api/v1/transactions?type=SAIDA&q=mercado&page=1&size=20');
    expect(result.totalElements).toBe(21);
    expect(result.items[0].description).toBe('Mercado');
  });

  test('sem filtros, chama a rota sem query string', async () => {
    authorizedFetchMock.mockResolvedValue(jsonResponse({ ...page, items: [] }));

    await fetchTransactions();

    expect(authorizedFetchMock).toHaveBeenCalledWith('/api/v1/transactions');
  });

  test('recusa uma resposta que não é página', async () => {
    authorizedFetchMock.mockResolvedValue(jsonResponse([page.items[0]]));

    await expect(fetchTransactions()).rejects.toThrow('A API retornou uma lista de transações inválida.');
  });
});
