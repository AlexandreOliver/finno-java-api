import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Account } from '../finance/model';
import { fetchMovements } from '../movements/api/movementsApi';
import MovementsTable from '../movements/components/MovementsTable';
import { refundableCents, type Movement } from '../movements/model/movement';
import MovementTotals, { sumMovements } from '../transactions/components/MovementTotals';
import RefundForm from './components/RefundForm';

vi.mock('../auth/api/authApi', () => ({ authorizedFetch: vi.fn() }));
const { authorizedFetch } = await import('../auth/api/authApi');
const authorizedFetchMock = vi.mocked(authorizedFetch);

const now = '2026-12-31T10:00';
const timeZone = 'America/Sao_Paulo';
const account = (overrides: Partial<Account>): Account => ({
  id: 'bank', label: 'Conta', type: 'BANK', institutionName: null, balanceCents: 0, upcomingCents: 0, openingBalanceCents: 0,
  openedOn: '2026-01-01', emergencyReserve: false, countsAsAvailable: false, closingDay: null, dueDay: null, ...overrides,
});
const accounts = [account({}), account({ id: 'card', label: 'Roxo', type: 'CREDIT_CARD', closingDay: 6, dueDay: 13 }), account({ id: 'rec', label: 'A receber', type: 'RECEIVABLE' })];
const noSides = { sourceAccountId: null, sourceAccountLabel: null, sourceAccountType: null, targetAccountId: null, targetAccountLabel: null, targetAccountType: null };
const purchase: Movement = {
  id: 'p1', type: 'SAIDA', description: 'Fone', amountCents: 20000, occurredAt: '2026-12-10T12:00', timeZone,
  accountId: 'card', accountLabel: 'Roxo', accountType: 'CREDIT_CARD', categoryId: 'cat', categoryLabel: 'Eletrônicos', ...noSides,
  refundedCents: 5000, purchaseRefundedCents: 5000, awaitingRefundCents: 0,
};
const refund: Movement = {
  id: 'r1', type: 'REEMBOLSO', description: 'Fone', amountCents: 5000, occurredAt: '2026-12-20T12:00', timeZone,
  accountId: 'bank', accountLabel: 'Conta', accountType: 'BANK', categoryId: null, categoryLabel: null, ...noSides,
};

function table(movements: Movement[], onRefund = vi.fn()) {
  render(<MovementsTable caption="Lista" categories={[]} emptyMessage="" movements={movements} onDelete={vi.fn()} onEdit={vi.fn()} onRefund={onRefund} />);
  return onRefund;
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('reembolso de compras no cartão', () => {
  test('a compra mostra o que restou de despesa, e o reembolso, um valor sem sinal', () => {
    table([purchase, refund]);
    const [, bought, refunded] = screen.getAllByRole('row');
    expect(bought.textContent).toMatch(/−\s?R\$\s?150,00/);
    expect(bought.textContent).toMatch(/de R\$\s?200,00/);
    expect(within(refunded).getByText('Reembolso')).toBeTruthy();
    expect(refunded.textContent).not.toMatch(/[−+]\s?R\$/);
  });

  test('o menu só oferece reembolso no que ainda pode ser reembolsado', () => {
    const onRefund = table([purchase, { ...purchase, id: 'p2', description: 'Pix', accountId: 'bank', accountType: 'BANK' }, refund]);
    fireEvent.click(screen.getByRole('button', { name: 'Opções de Fone' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reembolso: Fone' }));
    expect(onRefund).toHaveBeenCalledWith(purchase, 'receive');
    fireEvent.click(screen.getByRole('button', { name: 'Opções de Pix' }));
    expect(screen.queryByRole('button', { name: 'Reembolso: Pix' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Opções de reembolso de Fone' }));
    expect(screen.queryByRole('button', { name: /editar/i })).toBeNull();
    expect(refundableCents({ ...purchase, purchaseRefundedCents: 20000 })).toBe(0);
  });

  test('a etiqueta aparece na compra que aguarda, e o menu a tira', () => {
    const onRefund = table([{ ...purchase, awaitingRefundCents: 3000 }]);
    expect(screen.getByText('Aguardando reembolso').title).toMatch(/30,00/);
    fireEvent.click(screen.getByRole('button', { name: 'Opções de Fone' }));
    expect(screen.queryByRole('button', { name: /Aguardar reembolso/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Parar de aguardar: Fone' }));
    expect(onRefund.mock.calls[0][1]).toBe('stopExpecting');
  });

  test('registra o reembolso na conta escolhida, até o que falta', async () => {
    authorizedFetchMock.mockResolvedValue({ ok: true, status: 201 } as Response);
    render(<RefundForm accounts={accounts} kind="receive" now={now} onCancel={vi.fn()} onSubmit={async write => { await write(); return ''; }} purchase={purchase} timeZone={timeZone} />);
    expect(screen.getByLabelText<HTMLInputElement>('Valor reembolsado').value).toBe('150,00');
    expect(screen.getByLabelText<HTMLSelectElement>('Entrou em').value).toBe('card');
    expect(screen.queryByRole('option', { name: 'A receber' })).toBeNull();

    fireEvent.change(screen.getByLabelText('Valor reembolsado'), { target: { value: '150,01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar reembolso' }));
    expect(screen.getByRole('alert').textContent).toMatch(/150,00/);
    expect(authorizedFetchMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Valor reembolsado'), { target: { value: '80,00' } });
    fireEvent.change(screen.getByLabelText('Entrou em'), { target: { value: 'bank' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar reembolso' }));
    await waitFor(() => expect(authorizedFetchMock).toHaveBeenCalledTimes(1));
    const [path, init] = authorizedFetchMock.mock.calls[0];
    expect(path).toBe('/api/v1/transactions/p1/refunds');
    expect(JSON.parse(String(init?.body))).toEqual({ accountId: 'bank', amountCents: 8000, receivedAt: now, timeZone });
  });

  test('os totais da seleção descontam o reembolsado sem somá-lo às entradas', () => {
    expect(sumMovements([purchase, refund])).toEqual({ revenueCents: 0, expenseCents: 15000, transfersCents: 0, refundsCents: 5000 });
    const props = { confirming: false, deletedSoFar: null, onClear: vi.fn(), onChangeCategory: vi.fn(), onAskDelete: vi.fn(), onCancelDelete: vi.fn(), onConfirmDelete: vi.fn() };
    const totals = { revenueCents: 0, expenseCents: 0, transfersCents: 0 };
    const { rerender } = render(<MovementTotals {...props} selected={[]} totals={totals} />);
    expect(screen.queryByText('Reembolsos')).toBeNull();
    rerender(<MovementTotals {...props} selected={[refund]} totals={totals} />);
    expect(screen.getByText('Reembolsos')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /trocar categoria/i })).toBeNull();
  });

  test('a lista aceita reembolsos e envia o filtro dos que aguardam', async () => {
    const page = { items: [purchase, refund], page: 0, size: 20, totalElements: 2, totalPages: 1, revenueCents: 0, expenseCents: 15000, transfersCents: 0, refundsCents: 5000 };
    authorizedFetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => page } as Response);
    await expect(fetchMovements({ awaitingRefund: true, timeZone })).resolves.toEqual(page);
    expect(authorizedFetchMock).toHaveBeenCalledWith('/api/v1/movements?awaitingRefund=true&timeZone=America%2FSao_Paulo');
  });
});
