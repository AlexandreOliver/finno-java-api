import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import AccountForm from './components/AccountForm';
import BalanceSummary from './components/BalanceSummary';
import type { Account } from './model/account';

const account = (overrides: Partial<Account>): Account => ({
  id: 'x', label: 'Conta', type: 'BANK', institutionName: null, balanceCents: 0, upcomingCents: 0, openingBalanceCents: 0,
  openedOn: '2026-01-01', emergencyReserve: false, countsAsAvailable: false, closingDay: null, dueDay: null, wealthTreatment: 'AVAILABLE', ...overrides,
});

describe('caixinha', () => {
  test('pede uma das duas opções ao criar', async () => {
    const onCreate = vi.fn().mockResolvedValue('');
    render(<AccountForm onCancel={vi.fn()} onCreate={onCreate} onUpdate={vi.fn()} today="2026-12-31" />);
    fireEvent.click(screen.getByRole('button', { name: 'Caixinha' }));
    expect(screen.queryByLabelText('Disponível')).toBeNull();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Viagem' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(screen.getByRole('alert').textContent).toMatch(/escolha como/i);
    expect(onCreate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText('Só patrimônio'));
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    await waitFor(() => expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ type: 'POT', wealthTreatment: 'NET_WORTH_ONLY' })));
  });

  test('o cartão de transporte vira caixinha e continua fora do patrimônio', async () => {
    const onUpdate = vi.fn().mockResolvedValue('');
    render(<AccountForm editing={account({ wealthTreatment: 'OUTSIDE' })} onCancel={vi.fn()} onCreate={vi.fn()} onUpdate={onUpdate} today="2026-12-31" />);
    expect(within(screen.getByRole('group', { name: 'Tipo da conta' })).getAllByRole('button')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Caixinha' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith('x', expect.objectContaining({ type: 'POT', wealthTreatment: 'OUTSIDE' })));
  });

  test('uma conta disponível só vira caixinha depois da escolha, e os outros tipos não mudam', () => {
    const onUpdate = vi.fn().mockResolvedValue('');
    const { unmount } = render(<AccountForm editing={account({})} onCancel={vi.fn()} onCreate={vi.fn()} onUpdate={onUpdate} today="2026-12-31" />);
    fireEvent.click(screen.getByRole('button', { name: 'Caixinha' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    expect(screen.getByRole('alert').textContent).toMatch(/escolha como/i);
    expect(onUpdate).not.toHaveBeenCalled();
    unmount();
    render(<AccountForm editing={account({ type: 'POT', wealthTreatment: 'OUTSIDE' })} onCancel={vi.fn()} onCreate={vi.fn()} onUpdate={onUpdate} today="2026-12-31" />);
    expect(screen.queryByRole('group', { name: 'Tipo da conta' })).toBeNull();
  });

  test('o resumo mostra quanto há em caixinhas', () => {
    render(<BalanceSummary accounts={[account({ id: 'b', balanceCents: 1000 }), account({ id: 'p', type: 'POT', balanceCents: 5000, wealthTreatment: 'NET_WORTH_ONLY' })]} />);
    expect(screen.getByLabelText('Resumo dos saldos').textContent).toMatch(/Em caixinhas\s*R\$\s50,00/);
  });
});
