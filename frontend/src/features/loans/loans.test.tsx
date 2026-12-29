import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { authorizedFetch } from '../auth/api/authApi';
import { moneyAccounts, splitBalance, type Account } from '../accounts/model/account';
import type { Category } from '../finance/model';
import MovementsTable from '../movements/components/MovementsTable';
import type { Movement } from '../movements/model/movement';
import LoanForm from './components/LoanForm';
import LoansPanel from './components/LoansPanel';
import { debtorsOf, peopleOf, type Loan } from './model/loan';

vi.mock('../auth/api/authApi', () => ({ authorizedFetch: vi.fn() }));
const fetchMock = vi.mocked(authorizedFetch);

const account = (overrides: Partial<Account>): Account => ({
  id: 'bank', label: 'Nubank', type: 'BANK', institutionName: null, balanceCents: 99000, upcomingCents: 0, openingBalanceCents: 0,
  openedOn: '2026-01-01', emergencyReserve: false, countsAsAvailable: false, closingDay: null, dueDay: null, ...overrides,
});
const accounts = [account({}), account({ id: 'loans', label: 'A receber', type: 'RECEIVABLE', balanceCents: 1600 })];
const categories: Category[] = [{ id: 'other', label: 'Outros', description: '', appliesTo: 'SAIDA', isCustom: false, isEssential: false, color: '#fff' } as unknown as Category];
const loan = (overrides: Partial<Loan>): Loan => ({
  id: 'l1', person: 'João', description: null, amountCents: 1000, outstandingCents: 600, lentAt: '2026-12-20T10:00',
  timeZone: 'America/Sao_Paulo', accountId: 'bank', accountLabel: 'Nubank',
  settlements: [{ id: 's1', type: 'REPAYMENT', amountCents: 400, occurredAt: '2026-12-22T10:00', label: 'Nubank' }], ...overrides,
});
const loans = [
  loan({}),
  loan({ id: 'l2', person: 'joão', description: 'Almoço', amountCents: 1000, outstandingCents: 1000, settlements: [] }),
  loan({ id: 'l3', person: 'Ana', outstandingCents: 0 }),
];

const now = '2026-12-29T13:00';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const posts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')
  .map(([url, init]) => ({ url, body: JSON.parse(String(init?.body)) }));

beforeEach(() => {
  fetchMock.mockImplementation(async (_url, init) => (init?.method === 'POST' ? json({}, 201)
    : init?.method === 'DELETE' ? new Response(null, { status: 204 }) : json(loans)));
});
afterEach(() => vi.clearAllMocks());

function renderPanel() {
  const runWrite = vi.fn(async (write: () => Promise<unknown>) => void await write());
  render(<LoansPanel accounts={accounts} categories={categories} now={now} runWrite={runWrite} timeZone="America/Sao_Paulo" version={0} />);
}

describe('empréstimos', () => {
  test('o emprestado fica fora do disponível e a conta não aparece nos formulários', () => {
    expect(splitBalance(accounts)).toEqual({ availableCents: 99000, reserveCents: 0, investedCents: 0, receivableCents: 1600, totalCents: 100600 });
    expect(moneyAccounts(accounts).map(item => item.id)).toEqual(['bank']);
  });

  test('junta por pessoa, sem diferenciar maiúsculas, e tira quem quitou', () => {
    expect(debtorsOf(loans)).toMatchObject([{ person: 'João', outstandingCents: 1600 }]);
    expect(peopleOf(loans)).toEqual(['Ana', 'joão']);
  });

  test('sugere os nomes já usados e registra o empréstimo', async () => {
    const onSubmit = vi.fn().mockResolvedValue('');
    const { container } = render(<LoanForm accounts={accounts} now={now} onCancel={vi.fn()} onSubmit={onSubmit} timeZone="America/Sao_Paulo" />);
    await waitFor(() => expect(container.querySelectorAll('datalist option')).toHaveLength(2));
    fireEvent.change(screen.getByLabelText('Valor emprestado'), { target: { value: '10,00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Emprestar' }));
    expect(screen.getByRole('alert').textContent).toBe('Informe para quem você emprestou.');
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Para quem'), { target: { value: ' João ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Emprestar' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({
      accountId: 'bank', amountCents: 1000, lentAt: now, timeZone: 'America/Sao_Paulo', person: 'João', description: null,
    }));
  });

  test('a devolução sugere o que falta e não aceita mais do que isso', async () => {
    renderPanel();
    const list = await screen.findByRole('list', { name: 'Empréstimos a João' });
    fireEvent.click(within(list).getAllByRole('button', { name: 'Recebi de volta' })[0]);
    const amount = screen.getByLabelText<HTMLInputElement>('Valor recebido');
    expect(amount.value).toBe('6,00');
    fireEvent.change(amount, { target: { value: '6,01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar devolução' }));
    expect(screen.getByRole('alert').textContent).toMatch(/até R\$\s6,00/);
    fireEvent.change(amount, { target: { value: '2,00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar devolução' }));
    await screen.findByText('Devolução registrada.');
    expect(posts()).toEqual([{
      url: '/api/v1/loans/l1/repayments',
      body: { accountId: 'bank', amountCents: 200, receivedAt: now, timeZone: 'America/Sao_Paulo' },
    }]);
  });

  test('o que não volta vira despesa numa categoria', async () => {
    renderPanel();
    const list = await screen.findByRole('list', { name: 'Empréstimos a João' });
    fireEvent.click(within(list).getAllByRole('button', { name: 'Não vou receber' })[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Registrar como despesa' }));
    await screen.findByText('Baixa registrada como despesa.');
    expect(posts()).toEqual([{
      url: '/api/v1/loans/l2/write-offs',
      body: { categoryId: 'other', amountCents: 1000, writtenOffAt: now, timeZone: 'America/Sao_Paulo' },
    }]);
  });

  test('na lista de transações, mostra a pessoa e o tipo', () => {
    const base: Movement = {
      id: 'l1', type: 'TRANSFERENCIA', description: 'Almoço', amountCents: 1000, occurredAt: now, timeZone: 'America/Sao_Paulo',
      accountId: null, accountLabel: null, accountType: null, categoryId: null, categoryLabel: null,
      sourceAccountId: 'bank', sourceAccountLabel: 'Nubank', sourceAccountType: 'BANK',
      targetAccountId: 'loans', targetAccountLabel: 'A receber', targetAccountType: 'RECEIVABLE', counterparty: 'João',
    };
    render(<MovementsTable caption="Lista" categories={[]} emptyMessage="" movements={[base]} />);
    expect(screen.getByText('João · Almoço')).toBeTruthy();
    expect(screen.getByText('Empréstimo')).toBeTruthy();
  });
});
