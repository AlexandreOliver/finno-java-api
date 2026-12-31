import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import AppShell from '../workspace/AppShell';
import AccountForm from './components/AccountForm';
import BalanceSummary from './components/BalanceSummary';
import { splitBalance, type Account } from './model/account';

const account = (overrides: Partial<Account>): Account => ({
  id: 'x', label: 'Conta', type: 'BANK', institutionName: null, balanceCents: 0, upcomingCents: 0, openingBalanceCents: 0,
  openedOn: '2026-01-01', emergencyReserve: false, countsAsAvailable: false, closingDay: null, dueDay: null, ...overrides,
});

const accounts = [
  account({ id: 'bank', balanceCents: 300000 }),
  account({ id: 'card', label: 'Cartão', type: 'CREDIT_CARD', balanceCents: -50000 }),
  account({ id: 'liquid', label: 'Caixinha', type: 'INVESTMENT', balanceCents: 20000, countsAsAvailable: true }),
  account({ id: 'cdb', label: 'CDB', type: 'INVESTMENT', balanceCents: 900000, emergencyReserve: true }),
  account({ id: 'bond', label: 'Tesouro', type: 'INVESTMENT', balanceCents: 400000 }),
];

describe('saldo disponível', () => {
  test('separa a reserva e os investimentos sem liquidez', () => {
    expect(splitBalance(accounts)).toEqual({ availableCents: 270000, reserveCents: 900000, investedCents: 400000, receivableCents: 0, totalCents: 1570000 });
    // Uma conta de banco também pode ser a reserva.
    expect(splitBalance([account({ balanceCents: 100, emergencyReserve: true })]).reserveCents).toBe(100);
  });

  test('Contas mostra as três partes e o patrimônio', () => {
    render(<BalanceSummary accounts={accounts} />);
    const summary = screen.getByRole('region', { name: 'Resumo dos saldos' });
    expect(within(summary).getByText('Disponível').nextElementSibling?.textContent).toMatch(/R\$\s2\.700,00/);
    expect(within(summary).getByText('Reserva').nextElementSibling?.textContent).toMatch(/R\$\s9\.000,00/);
    expect(within(summary).getByText('Investido').nextElementSibling?.textContent).toMatch(/R\$\s4\.000,00/);
    expect(within(summary).getByText('Patrimônio').nextElementSibling?.textContent).toMatch(/R\$\s15\.700,00/);
  });

  test('o menu destaca o disponível e só detalha o que existe', () => {
    const props = { current: 'overview' as const, onNavigate: vi.fn(), onSignOut: vi.fn(), children: null };
    const { rerender } = render(<AppShell {...props} balance={splitBalance(accounts)} />);
    expect(screen.getByText('Saldo disponível').nextElementSibling?.textContent).toMatch(/R\$\s2\.700,00/);
    expect(screen.getByText('Patrimônio').nextElementSibling?.textContent).toMatch(/R\$\s15\.700,00/);
    rerender(<AppShell {...props} balance={splitBalance([accounts[0]])} />);
    expect(screen.queryByText('Patrimônio')).toBeNull();
  });

  test('o tratamento segue o tipo até ser escolhido, e a reserva só aparece em Só patrimônio', async () => {
    const onCreate = vi.fn().mockResolvedValue('');
    render(<AccountForm onCancel={vi.fn()} onCreate={onCreate} onUpdate={vi.fn()} today="2026-12-20" />);
    const checked = () => (screen.getAllByRole('radio') as HTMLInputElement[]).find(radio => radio.checked)?.value;
    expect(checked()).toBe('AVAILABLE');
    expect(screen.queryByLabelText('É reserva de emergência')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Investimento' }));
    expect(checked()).toBe('NET_WORTH_ONLY');
    fireEvent.click(screen.getByLabelText('É reserva de emergência'));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Caixinha' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    await waitFor(() => expect(onCreate).toHaveBeenLastCalledWith(expect.objectContaining({
      wealthTreatment: 'NET_WORTH_ONLY', countsAsAvailable: false, emergencyReserve: true })));
    fireEvent.click(screen.getByLabelText('Disponível'));
    expect(screen.queryByLabelText('É reserva de emergência')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    await waitFor(() => expect(onCreate).toHaveBeenLastCalledWith(expect.objectContaining({
      wealthTreatment: 'AVAILABLE', countsAsAvailable: true, emergencyReserve: false })));
  });
});
