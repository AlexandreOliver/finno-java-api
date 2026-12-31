import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Movement } from '../model/movement';
import { fetchMovements } from './movementsApi';

vi.mock('../../auth/api/authApi', () => ({ authorizedFetch: vi.fn() }));
const { authorizedFetch } = await import('../../auth/api/authApi');
const authorizedFetchMock = vi.mocked(authorizedFetch);

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body } as Response;
}

const empty = { sourceAccountId: null, sourceAccountLabel: null, sourceAccountType: null, targetAccountId: null, targetAccountLabel: null, targetAccountType: null };

const expense: Movement = {
  id: 'm1', type: 'SAIDA', description: 'Mercado', amountCents: 4200, occurredAt: '2026-12-20T14:35', timeZone: 'America/Sao_Paulo',
  accountId: 'bank', accountLabel: 'Conta', accountType: 'BANK', categoryId: 'food', categoryLabel: 'Alimentação', ...empty,
};

const transfer: Movement = {
  id: 'm2', type: 'TRANSFERENCIA', description: null, amountCents: 15000, occurredAt: '2026-12-19T10:30', timeZone: 'America/Sao_Paulo',
  accountId: null, accountLabel: null, accountType: null, categoryId: null, categoryLabel: null,
  sourceAccountId: 'bank', sourceAccountLabel: 'Conta', sourceAccountType: 'BANK',
  targetAccountId: 'cash', targetAccountLabel: 'Carteira', targetAccountType: 'CASH',
};

const page = { items: [expense, transfer], page: 0, size: 20, totalElements: 2, totalPages: 1, revenueCents: 0, expenseCents: 4200, transfersCents: 15000 };

afterEach(() => {
  vi.clearAllMocks();
});

describe('fetchMovements', () => {
  test('envia os filtros preenchidos e aceita receitas, despesas e transferências', async () => {
    authorizedFetchMock.mockResolvedValueOnce(jsonResponse(page));
    await expect(fetchMovements({ from: '2026-12-01', to: '2026-12-31', type: 'TRANSFERENCIA', accountIds: ['bank', 'cash'], q: '', page: 0, size: 20, timeZone: 'America/Sao_Paulo' }))
      .resolves.toEqual(page);
    expect(authorizedFetchMock).toHaveBeenCalledWith('/api/v1/movements?from=2026-12-01&to=2026-12-31&type=TRANSFERENCIA&page=0&size=20&timeZone=America%2FSao_Paulo&accountId=bank&accountId=cash');
  });

  test('rejeita uma transferência com campos de transação ou sem a conta de destino', async () => {
    authorizedFetchMock.mockResolvedValueOnce(jsonResponse({ ...page, items: [{ ...transfer, categoryId: 'food' }] }));
    await expect(fetchMovements()).rejects.toThrow(/movimentações inválida/);
    authorizedFetchMock.mockResolvedValueOnce(jsonResponse({ ...page, items: [{ ...transfer, targetAccountId: null }] }));
    await expect(fetchMovements()).rejects.toThrow(/movimentações inválida/);
  });

  test('rejeita uma página sem o total de transferências', async () => {
    const { transfersCents: _, ...withoutTransfers } = page;
    authorizedFetchMock.mockResolvedValueOnce(jsonResponse(withoutTransfers));
    await expect(fetchMovements()).rejects.toThrow(/movimentações inválida/);
    expect(authorizedFetchMock).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/v1\/movements\?timeZone=[^&]+$/));
  });
});
