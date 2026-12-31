import { afterEach, describe, expect, test, vi } from 'vitest';
import { createAccount, deleteAccount, fetchAccounts, updateAccount } from './accountsApi';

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
  upcomingCents: 0,
  openingBalanceCents: 100000,
  openedOn: '2026-06-15',
  emergencyReserve: false, countsAsAvailable: false, wealthTreatment: 'AVAILABLE' as const, closingDay: null,
  dueDay: null,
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
      emergencyReserve: false, countsAsAvailable: false, wealthTreatment: 'AVAILABLE' as const, closingDay: null,
      dueDay: null,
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

  test('edita nome, saldo inicial e data de abertura', async () => {
    authorizedFetchMock.mockResolvedValue(jsonResponse({ ...account, label: 'Reserva de emergência', openingBalanceCents: 80000 }));

    const result = await updateAccount('a1', {
      type: 'BANK',
      label: 'Reserva de emergência',
      institutionName: 'Banco Exemplo',
      openingBalanceCents: 80000,
      openedOn: '2026-03-01',
      emergencyReserve: false, countsAsAvailable: false, wealthTreatment: 'AVAILABLE' as const, closingDay: null,
      dueDay: null,
    });

    const [path, init] = authorizedFetchMock.mock.calls[0];
    expect(path).toBe('/api/v1/accounts/a1');
    expect(init?.method).toBe('PUT');
    expect(JSON.parse(String(init?.body))).toEqual({
      type: 'BANK',
      label: 'Reserva de emergência',
      institutionName: 'Banco Exemplo',
      openingBalanceCents: 80000,
      openedOn: '2026-03-01',
      emergencyReserve: false, countsAsAvailable: false, wealthTreatment: 'AVAILABLE' as const, closingDay: null,
      dueDay: null,
    });
    expect(result.label).toBe('Reserva de emergência');
  });

  test('exclui uma conta e propaga a recusa da API', async () => {
    authorizedFetchMock.mockResolvedValueOnce({ ok: true, status: 204 } as Response);
    await expect(deleteAccount('a1')).resolves.toBeUndefined();
    expect(authorizedFetchMock).toHaveBeenCalledWith('/api/v1/accounts/a1', { method: 'DELETE' });

    authorizedFetchMock.mockResolvedValueOnce(jsonResponse({ status: 409 }, 409));
    await expect(deleteAccount('a1')).rejects.toThrow();
  });
});
