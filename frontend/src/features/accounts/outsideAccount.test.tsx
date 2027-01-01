import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import type { Category } from '../finance/model';
import MovementsTable from '../movements/components/MovementsTable';
import type { Movement } from '../movements/model/movement';
import { sumMovements } from '../transactions/components/MovementTotals';
import TransactionForm from '../transactions/components/TransactionForm';
import TransferForm from '../transfers/components/TransferForm';
import AccountForm from './components/AccountForm';
import BalanceSummary from './components/BalanceSummary';
import { netWorthAccounts, splitBalance, treatmentOf, type Account } from './model/account';

const account = (overrides: Partial<Account>): Account => ({
  id: 'x', label: 'Conta', type: 'BANK', institutionName: null, balanceCents: 0, upcomingCents: 0, openingBalanceCents: 0,
  openedOn: '2026-01-01', emergencyReserve: false, countsAsAvailable: false, closingDay: null, dueDay: null, ...overrides,
});
const bank = account({ id: 'bank', label: 'Banco', balanceCents: 90000, wealthTreatment: 'AVAILABLE' });
const transit = account({ id: 'transit', label: 'Transporte', balanceCents: 9524, wealthTreatment: 'OUTSIDE' });
const categories: Category[] = [
  { id: 'transport', label: 'Transporte', description: null, appliesTo: 'SAIDA', color: '#fff' } as unknown as Category,
  { id: 'salary', label: 'Salário', description: null, appliesTo: 'ENTRADA', color: '#fff' } as unknown as Category,
];

const base: Movement = {
  id: 'fare', type: 'SAIDA', description: 'Passagem', amountCents: 238, occurredAt: '2027-01-04T08:00', timeZone: 'America/Sao_Paulo',
  accountId: 'transit', accountLabel: 'Transporte', accountType: 'BANK', categoryId: 'transport', categoryLabel: 'Transporte',
  sourceAccountId: null, sourceAccountLabel: null, sourceAccountType: null,
  targetAccountId: null, targetAccountLabel: null, targetAccountType: null,
};
const topUp: Movement = {
  ...base, id: 'topup', type: 'TRANSFERENCIA', description: null, amountCents: 10000,
  accountId: null, accountLabel: null, accountType: null,
  sourceAccountId: 'bank', sourceAccountLabel: 'Banco', sourceAccountType: 'BANK',
  targetAccountId: 'transit', targetAccountLabel: 'Cartão', targetAccountType: 'BANK',
};

describe('conta fora do patrimônio', () => {
  test('não entra no saldo, e as outras seguem a regra anterior enquanto a API não manda a opção', () => {
    expect(splitBalance([bank, transit])).toMatchObject({ availableCents: 90000, totalCents: 90000 });
    expect(netWorthAccounts([bank, transit])).toEqual([bank]);
    expect(treatmentOf(account({ type: 'INVESTMENT' }))).toBe('NET_WORTH_ONLY');
    expect(treatmentOf(account({}))).toBe('AVAILABLE');
    render(<BalanceSummary accounts={[bank, transit]} />);
    expect(screen.getByLabelText('Resumo dos saldos').textContent).toMatch(/Total\s*R\$\s900,00/);
  });

  test('o formulário cria a conta e explica a escolha', async () => {
    const onCreate = vi.fn().mockResolvedValue('');
    render(<AccountForm onCancel={vi.fn()} onCreate={onCreate} onUpdate={vi.fn()} today="2026-12-31" />);
    fireEvent.click(screen.getByLabelText('Fora do patrimônio'));
    expect(screen.getByText(/conta como despesa/i)).not.toBeNull();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Transporte' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    await waitFor(() => expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ wealthTreatment: 'OUTSIDE', emergencyReserve: false })));
  });

  test('a recarga pede uma categoria de despesa, e o dinheiro não sai da conta', async () => {
    const onSubmit = vi.fn(async () => true);
    render(<TransferForm accounts={[transit, bank]} categories={categories} feedback="" feedbackType="error" initialSourceId="transit"
      initialTargetId="transit" isSubmitting={false} now="2026-12-31T15:00" onCancel={vi.fn()} onSubmit={onSubmit} timeZone="America/Sao_Paulo" />);
    expect(within(screen.getByLabelText('Origem')).getAllByRole('option')).toHaveLength(1);
    expect((screen.getByLabelText('Origem') as HTMLSelectElement).value).toBe('bank');
    const category = screen.getByLabelText(/categoria da despesa/i);
    expect(within(category).queryByText('Salário')).toBeNull();
    fireEvent.change(screen.getByLabelText('Valor transferido'), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Transferir' }));
    expect(screen.getByRole('alert').textContent).toMatch(/categoria/i);
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(category, { target: { value: 'transport' } });
    fireEvent.click(screen.getByRole('button', { name: 'Transferir' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ targetAccountId: 'transit', categoryId: 'transport' })));
  });

  test('uma receita não pode ser lançada na conta, nem trocando o tipo de uma passagem', async () => {
    const onSubmit = vi.fn(async () => '');
    render(<TransactionForm accounts={[transit, bank]} categories={categories} initial={{ accountId: 'transit', amountCents: 238, description: 'Passagem' }}
      now="2026-12-31T15:00" onCancel={vi.fn()} onSubmit={onSubmit} timeZone="America/Sao_Paulo" />);
    const select = () => screen.getByRole('combobox', { name: /^Conta/ }) as HTMLSelectElement;
    expect(select().value).toBe('transit');
    fireEvent.click(screen.getByRole('button', { name: 'Receita' }));
    expect(select().value).toBe('');
    expect(within(select()).queryByText('Transporte')).toBeNull();
    expect(screen.getByText(/só entra por transferência/)).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar' }));
    expect(screen.getByRole('alert').textContent).toMatch(/escolha uma conta/i);
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(select(), { target: { value: 'bank' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ type: 'ENTRADA', accountId: 'bank' })));
  });

  test('o subtotal conta a recarga como despesa e ignora as passagens, como a API', () => {
    expect(sumMovements([topUp, base, { ...base, id: 'food', accountId: 'bank', amountCents: 500 }], new Set(['transit'])))
      .toEqual({ revenueCents: 0, expenseCents: 10500, transfersCents: 0, refundsCents: 0 });
  });

  test('a lista mostra a recarga como despesa e não deixa editá-la', () => {
    render(<MovementsTable caption="Lista" categories={categories} emptyMessage="" movements={[topUp, base]} onDelete={vi.fn()} onEdit={vi.fn()} outsideAccountIds={new Set(['transit'])} />);
    const [, first, second] = screen.getAllByRole('row');
    expect(first.textContent).toMatch(/Banco → Cartão/);
    expect(first.textContent).toMatch(/[-−]\s?R\$\s100,00/);
    expect(within(second).getByTitle('Só muda o saldo desta conta')).not.toBeNull();
    fireEvent.click(within(first).getByRole('button', { name: /opções de recarga/i }));
    expect(screen.queryByText('Editar')).toBeNull();
  });
});
