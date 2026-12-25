import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { FinanceDataProvider } from '../finance/FinanceDataContext';
import type { Account } from '../accounts/model/account';
import type { Category } from '../finance/model';
import PlannedItemForm from './components/PlannedItemForm';
import { describeFrequency, type PlannedItem, type PlannedOccurrence } from './model/planned';
import PlanningPage, { addMonths } from './pages/PlanningPage';

vi.mock('../auth/api/authApi', () => ({ authorizedFetch: vi.fn() }));
const { authorizedFetch } = await import('../auth/api/authApi');
const authorizedFetchMock = vi.mocked(authorizedFetch);

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body } as Response;
}

const TIME_ZONE = 'America/Sao_Paulo';
const NOW = '2026-12-20T10:00';

const bank: Account = {
  id: 'bank', label: 'Conta', type: 'BANK', institutionName: null, balanceCents: 100000, upcomingCents: 0,
  openingBalanceCents: 0, openedOn: '2026-01-01', emergencyReserve: false, closingDay: null, dueDay: null,
};
const card: Account = {
  id: 'card', label: 'Cartão', type: 'CREDIT_CARD', institutionName: null, balanceCents: 0, upcomingCents: 0,
  openingBalanceCents: 0, openedOn: '2026-01-01', emergencyReserve: false, closingDay: 6, dueDay: 13,
};
const categories: Category[] = [
  { id: 'cat-home', label: 'Moradia', description: '', appliesTo: 'SAIDA', custom: false, color: '#fff' },
  { id: 'cat-salary', label: 'Salário', description: '', appliesTo: 'ENTRADA', custom: false, color: '#fff' },
];

const salary: PlannedItem = {
  id: 'p-salary', description: 'Salário', type: 'ENTRADA', amountCents: 480000, accountId: 'bank', accountLabel: 'Conta',
  accountType: 'BANK', categoryId: 'cat-salary', categoryLabel: 'Salário', frequency: 'MONTHLY', startsOn: '2026-12-05',
  endsOn: null, installments: 1, includePast: true,
};

const occurrence = (dueOn: string, overrides: Partial<PlannedOccurrence> = {}): PlannedOccurrence => ({
  plannedItemId: 'p-salary', dueOn, description: 'Salário', type: 'ENTRADA', amountCents: 480000, accountId: 'bank',
  accountLabel: 'Conta', accountType: 'BANK', categoryId: 'cat-salary', categoryLabel: 'Salário', frequency: 'MONTHLY',
  installments: 1, status: 'PENDING', overdue: false, movementId: null, realizedAmountCents: null, ...overrides,
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('planejamento', () => {
  test('descreve a frequência e soma meses', () => {
    expect(describeFrequency({ frequency: 'MONTHLY', startsOn: '2026-12-05', endsOn: null })).toBe('Todo dia 5');
    expect(describeFrequency({ frequency: 'YEARLY', startsOn: '2027-03-15', endsOn: '2030-03-15' })).toBe('Todo ano em 15/03, até 15/03/2030');
    expect(describeFrequency({ frequency: 'ONCE', startsOn: '2027-01-20', endsOn: null })).toBe('Uma vez em 20/01/2027');
    expect(addMonths('2026-12', 2)).toBe('2027-02');
    expect(addMonths('2027-01', -3)).toBe('2026-10');
  });

  test('cria um planejado mensal e só parcela despesa de uma vez no cartão', async () => {
    const onSubmit = vi.fn().mockResolvedValue('');
    render(<PlannedItemForm accounts={[bank, card]} categories={categories} onCancel={vi.fn()} onSubmit={onSubmit} today="2026-12-20" />);

    fireEvent.change(screen.getByLabelText(/valor previsto/i), { target: { value: '1.800,00' } });
    fireEvent.change(screen.getByLabelText(/descrição/i), { target: { value: 'Aluguel' } });
    fireEvent.change(screen.getByLabelText(/a partir de/i), { target: { value: '2027-01-10' } });
    fireEvent.change(screen.getByLabelText(/até/i), { target: { value: '2027-12-10' } });
    fireEvent.click(screen.getByRole('button', { name: /criar planejado/i }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({
      description: 'Aluguel', type: 'SAIDA', amountCents: 180000, accountId: 'bank', categoryId: 'cat-home',
      frequency: 'MONTHLY', startsOn: '2027-01-10', endsOn: '2027-12-10', installments: 1, includePast: false,
    }));

    fireEvent.change(screen.getByLabelText(/^conta$/i), { target: { value: 'card' } });
    expect(screen.queryByLabelText(/parcelas/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Uma vez' }));
    expect(screen.queryByLabelText(/até/i)).toBeNull();
    fireEvent.change(screen.getByLabelText(/parcelas/i), { target: { value: '5' } });
    expect(screen.getByText(/5x de R\$\s360,00/)).toBeTruthy();
  });

  test('com início no passado, "Contar da data de início?" desmarcado conta a partir do cadastro', async () => {
    const onSubmit = vi.fn().mockResolvedValue('');
    render(<PlannedItemForm accounts={[bank]} categories={categories} onCancel={vi.fn()} onSubmit={onSubmit} today="2026-12-25" />);

    expect(screen.queryByRole('checkbox', { name: /já houve pagamentos desde 20\/12\?/i })).toBeNull();
    fireEvent.change(screen.getByLabelText(/valor previsto/i), { target: { value: '110,00' } });
    fireEvent.change(screen.getByLabelText(/descrição/i), { target: { value: 'Claude' } });
    fireEvent.change(screen.getByLabelText(/a partir de/i), { target: { value: '2026-12-20' } });
    const checkbox = screen.getByRole('checkbox', { name: /já houve pagamentos desde 20\/12\?/i }) as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /criar planejado/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ startsOn: '2026-12-20', includePast: false })));

    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole('button', { name: /criar planejado/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ includePast: true })));
  });

  test('lança uma ocorrência com o formulário preenchido e pula outra', async () => {
    let occurrences = [occurrence('2026-12-05', { overdue: true }), occurrence('2027-01-05')];
    authorizedFetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url === '/api/v1/accounts') return jsonResponse([bank, card]);
      if (url === '/api/v1/categories') return jsonResponse(categories.map(({ color: _color, ...rest }) => rest));
      if (url === '/api/v1/planned-items') return jsonResponse([salary]);
      if (url.startsWith('/api/v1/planned-items/occurrences')) return jsonResponse(occurrences);
      if (method === 'POST' && url.endsWith('/realize')) {
        const body = JSON.parse(String(init?.body));
        occurrences = [occurrence('2026-12-05', { status: 'REALIZED', movementId: 'm1', realizedAmountCents: body.amountCents }), occurrences[1]];
        return jsonResponse(occurrences[0], 201);
      }
      if (method === 'POST' && url.includes('/skip')) {
        occurrences = [occurrences[0], occurrence('2027-01-05', { status: 'SKIPPED' })];
        return jsonResponse(occurrences[1]);
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    render(<FinanceDataProvider><PlanningPage now={NOW} timeZone={TIME_ZONE} /></FinanceDataProvider>);

    const decemberGroup = await screen.findByRole('button', { name: /Dezembro de 2026/ });
    expect(decemberGroup.getAttribute('aria-expanded')).toBe('false');
    expect(decemberGroup.textContent).toMatch(/1 planejado.*Entradas.*R\$\s4\.800,00.*Saídas.*R\$\s0,00.*Saldo.*\+ R\$\s4\.800,00/);
    expect(screen.queryByRole('list', { name: 'Planejados de dezembro de 2026' })).toBeNull();
    fireEvent.click(decemberGroup);
    fireEvent.click(screen.getByRole('button', { name: /Janeiro de 2027/ }));
    const december = screen.getByRole('list', { name: 'Planejados de dezembro de 2026' });
    expect(within(december).getByText('Atrasado')).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Receitas planejadas' }).textContent).toMatch(/Todo dia 5/);

    fireEvent.click(within(december).getByRole('button', { name: 'Lançar Salário de 05/12' }));
    const panel = screen.getByRole('dialog', { name: 'Lançar receita planejada' });
    const amount = panel.querySelector('input[name="amount"]') as HTMLInputElement;
    expect(amount.value).toBe('4800,00');
    expect((panel.querySelector('input[name="paidAt"]') as HTMLInputElement).value).toBe('2026-12-05T12:00');
    fireEvent.change(amount, { target: { value: '4.805,00' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Lançar' }));

    expect(await screen.findByText('"Salário" foi lançado.')).toBeTruthy();
    const realize = authorizedFetchMock.mock.calls.find(([url]) => String(url).endsWith('/realize'));
    expect(String(realize?.[0])).toBe('/api/v1/planned-items/p-salary/occurrences/2026-12-05/realize');
    expect(JSON.parse(String(realize?.[1]?.body))).toMatchObject({
      type: 'ENTRADA', amountCents: 480500, accountId: 'bank', categoryId: 'cat-salary', paidAt: '2026-12-05T12:00', timeZone: TIME_ZONE,
    });
    await waitFor(() => expect(screen.getByText(/lançado R\$\s4\.805,00/)).toBeTruthy());

    const january = screen.getByRole('list', { name: 'Planejados de janeiro de 2027' });
    fireEvent.click(within(january).getByRole('button', { name: 'Pular Salário de 05/01' }));
    expect(await screen.findByText('"Salário" de 05/01 foi pulado.')).toBeTruthy();
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Planejados de janeiro de 2027' })).getByText('Pulado')).toBeTruthy());
  });
});
