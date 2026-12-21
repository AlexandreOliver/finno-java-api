import { afterEach, describe, expect, test, vi } from 'vitest';
import { createAccount, fetchAccounts } from './accountsApi';

vi.mock('../../auth/api/authApi', () => ({ authorizedFetch: vi.fn() }));
const { authorizedFetch } = await import('../../auth/api/authApi');
const authorizedFetchMock = vi.mocked(authorizedFetch);

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body } as Response;
}

const account = {
  id: 'a1',
  label: 'Reserva',
  type: 'BANK',
  institutionName: 'Banco Exemplo',
  balanceCents: 120000,
  openingBalanceCents: 100000,
  openedOn: '2026-06-15',
};

afterEach(() => {
  vi.clearAllMocks();
});

describe('accountsApi', () => {
  test('envia o saldo inicial e a data de abertura ao cadastrar', async () => {
    authorizedFetchMock.mockResolvedValue(jsonResponse(account, 201));

    const result = await createAccount({
      label: 'Reserva',
      type: 'BANK',
      institutionName: 'Banco Exemplo',
      openingBalanceCents: 100000,
      openedOn: '2026-06-15',
    });

    const [, init] = authorizedFetchMock.mock.calls[0];
    expect(JSON.parse(String(init?.body))).toMatchObject({ openingBalanceCents: 100000, openedOn: '2026-06-15' });
    expect(result.openedOn).toBe('2026-06-15');
  });

  test('recusa conta sem data de abertura', async () => {
    const { openedOn: _openedOn, ...withoutOpenedOn } = account;
    authorizedFetchMock.mockResolvedValue(jsonResponse([withoutOpenedOn]));

    await expect(fetchAccounts()).rejects.toThrow('A API retornou uma lista de contas inválida.');
  });
});
