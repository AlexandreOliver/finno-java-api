import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { FinanceDataProvider } from '../finance/FinanceDataContext';
import type { Account } from '../accounts/model/account';
import type { Category } from '../finance/model';
import type { ProjectionMonth } from '../analysis/model/analysis';
import MonthBalanceChart from './components/MonthBalanceChart';
import NetWorthChart from './components/NetWorthChart';
import PlannedChart from './components/PlannedChart';
import PlannedItemForm from './components/PlannedItemForm';
import { describeFrequency, sumPlanned, type PlannedItem, type PlannedOccurrence } from './model/planned';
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
  openingBalanceCents: 0, openedOn: '2026-01-01', emergencyReserve: false, countsAsAvailable: false, closingDay: null, dueDay: null,
};
const card: Account = {
  id: 'card', label: 'Cartão', type: 'CREDIT_CARD', institutionName: null, balanceCents: 0, upcomingCents: 0,
  openingBalanceCents: 0, openedOn: '2026-01-01', emergencyReserve: false, countsAsAvailable: false, closingDay: 6, dueDay: 13,
};
const categories: Category[] = [
  { id: 'cat-home', label: 'Moradia', description: '', appliesTo: 'SAIDA', custom: false, essential: false, color: '#fff' },
  { id: 'cat-salary', label: 'Salário', description: '', appliesTo: 'ENTRADA', custom: false, essential: false, color: '#fff' },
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

const projected = (month: string, surplusCents: number, endBalanceCents: number): ProjectionMonth => ({
  month, revenueCents: 480000, expenseCents: 480000 - surplusCents, surplusCents, installmentsCents: 0, endBalanceCents,
  availableCents: endBalanceCents, reserveCents: 0, investedCents: 0, plannedSavingsCents: 0, missingSavingsCents: 0, hasIncome: true, reserveUsedCents: 0,
});
const allAvailable = (cents: number) => ({ availableCents: cents, reserveCents: 0, investedCents: 0, receivableCents: 0, totalCents: cents });
const projection = { today: '2026-12-20', months: [projected('2026-12', 480000, 580000), projected('2027-01', -80000, 500000)] };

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
      if (url.startsWith('/api/v1/analysis/projection')) return jsonResponse(projection);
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

    const chart = await screen.findByRole('group', { name: 'Receitas e despesas planejadas por mês' });
    expect(screen.getByText(/^Cresce R\$\s4\.000,00 até jan\/2027/)).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Saldo previsto de cada mês' })).toBeTruthy();
    const january = within(chart).getByRole('button', { name: /^Janeiro de 2027: receitas R\$\s4\.800,00, despesas R\$\s0,00$/ });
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

    fireEvent.click(january);
    expect(screen.queryByRole('list', { name: 'Planejados de dezembro de 2026' })).toBeNull();
    fireEvent.click(within(screen.getByRole('list', { name: 'Planejados de janeiro de 2027' })).getByRole('button', { name: 'Pular Salário de 05/01' }));
    expect(await screen.findByText('"Salário" de 05/01 foi pulado.')).toBeTruthy();
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Planejados de janeiro de 2027' })).getByText('Pulado')).toBeTruthy());
  });

  test('soma o planejado: as lançadas pelo previsto e as puladas de fora', () => {
    const rent = { type: 'SAIDA' as const, amountCents: 180000 };
    const list = [
      occurrence('2026-12-05', { status: 'REALIZED', realizedAmountCents: 480500 }),
      occurrence('2026-12-06', { status: 'SKIPPED' }),
      occurrence('2026-12-10', rent),
      occurrence('2026-12-11', { ...rent, status: 'SKIPPED' }),
    ];
    expect(sumPlanned(list, 'ENTRADA')).toBe(480000);
    expect(sumPlanned(list, 'SAIDA')).toBe(180000);
  });

  test('o gráfico tem duas barras por mês, na mesma escala, mostra os valores e escolhe o mês', () => {
    const onSelect = vi.fn();
    render(
      <PlannedChart
        months={[
          { month: '2026-12', revenueCents: 400000, expenseCents: 200000 },
          { month: '2027-01', revenueCents: 0, expenseCents: 100000 },
        ]}
        onSelect={onSelect}
        selectedMonth="2026-12"
      />,
    );
    const [december, january] = screen.getAllByRole('button');
    const heights = (button: HTMLElement) => Array.from(button.querySelectorAll<HTMLElement>('[style]')).map(bar => bar.style.height);
    expect(heights(december)).toEqual(['100%', '50%']);
    expect(heights(january)).toEqual(['0%', '25%']);
    expect(december.getAttribute('aria-pressed')).toBe('true');

    expect(screen.queryByTestId('chart-tooltip')).toBeNull();
    fireEvent.focus(january);
    expect(screen.getByTestId('chart-tooltip').textContent).toMatch(/Janeiro de 2027Receitas\s?R\$\s0,00Despesas\s?R\$\s1\.000,00/);
    fireEvent.click(january);
    expect(onSelect).toHaveBeenCalledWith('2027-01');
  });

  test('os atrasados de meses anteriores e as setas de mês, só dentro dos doze meses', async () => {
    authorizedFetchMock.mockImplementation(async input => {
      const url = String(input);
      if (url === '/api/v1/accounts') return jsonResponse([bank]);
      if (url === '/api/v1/categories') return jsonResponse([]);
      if (url.startsWith('/api/v1/analysis/projection')) return jsonResponse(projection);
      if (url.startsWith('/api/v1/planned-items/occurrences')) return jsonResponse([occurrence('2026-11-05', { overdue: true })]);
      return jsonResponse([]);
    });
    render(<FinanceDataProvider><PlanningPage now={NOW} timeZone={TIME_ZONE} /></FinanceDataProvider>);

    fireEvent.click(await screen.findByRole('button', { name: /1 atrasado de meses anteriores/ }));
    expect(within(screen.getByRole('list', { name: 'Planejados atrasados' })).getByText('Salário')).toBeTruthy();
    expect(screen.getByText('Nada planejado neste mês.')).toBeTruthy();

    const navigator = within(screen.getByRole('group', { name: 'Mês da lista' }));
    const previous = navigator.getByRole('button', { name: 'Mês anterior' }) as HTMLButtonElement;
    const next = navigator.getByRole('button', { name: 'Próximo mês' }) as HTMLButtonElement;
    expect(previous.disabled).toBe(true);
    for (let index = 0; index < 11; index += 1) {
      fireEvent.click(next);
    }
    expect(navigator.getByText('Novembro de 2027')).toBeTruthy();
    expect(next.disabled).toBe(true);
  });

  test('a evolução do patrimônio diz se cresce ou diminui a partir de hoje', () => {
    const props = { months: projection.months, onSelect: vi.fn(), selectedMonth: '2026-12' };
    const { rerender } = render(<NetWorthChart {...props} today={allAvailable(400000)} />);
    expect(screen.getByText(/^Cresce R\$\s1\.000,00 até jan\/2027/).textContent).toMatch(/\(\+ 25%\)/);
    fireEvent.focus(screen.getByRole('button', { name: /^Janeiro de 2027: patrimônio de R\$\s5\.000,00/ }));
    expect(screen.getByTestId('chart-tooltip').textContent).toMatch(/No mês−\sR\$\s800,00/);

    rerender(<NetWorthChart {...props} today={allAvailable(625000)} />);
    expect(screen.getByText(/^Diminui R\$\s1\.250,00 até jan\/2027/).textContent).toMatch(/\(− 20%\)/);
    rerender(<NetWorthChart {...props} today={allAvailable(500000)} />);
    expect(screen.getByText('Fica igual até jan/2027')).toBeTruthy();
  });

  test('a previsão mostra o disponível à parte e avisa quando a meta de poupança não cabe', () => {
    const split = { availableCents: 300000, reserveCents: 100000, investedCents: 0, receivableCents: 0, totalCents: 400000 };
    const months = [
      { ...projected('2026-12', 0, 400000), availableCents: 0, reserveCents: 400000, plannedSavingsCents: 300000, missingSavingsCents: 20000 },
      { ...projected('2027-01', -50000, 350000), availableCents: -50000, reserveCents: 400000, missingSavingsCents: 320000 },
    ];
    render(<NetWorthChart months={months} onSelect={vi.fn()} selectedMonth="2026-12" today={split} />);
    fireEvent.focus(screen.getByRole('button', { name: /^Dezembro de 2026: patrimônio de R\$\s4\.000,00 no fim do mês, R\$\s0,00 disponível/ }));
    expect(screen.getByTestId('chart-tooltip').textContent).toMatch(/DisponívelR\$\s0,00ReservaR\$\s4\.000,00InvestidoR\$\s0,00A guardar no mêsR\$\s3\.000,00/);
    expect(screen.getByText(/não cabe em dez\/2026: faltam R\$\s200,00 no disponível\. O mesmo acontece em mais 1 mês\./)).toBeTruthy();
    expect(screen.getByText(/O disponível fica negativo em jan\/2027/)).toBeTruthy();
  });

  test('marca os meses sem renda planejada e diz até quando a reserva cobre', () => {
    const split = { availableCents: 100000, reserveCents: 200000, investedCents: 0, receivableCents: 0, totalCents: 300000 };
    const months = [
      projected('2026-12', 0, 300000),
      { ...projected('2027-01', -150000, 150000), availableCents: 0, reserveCents: 150000, hasIncome: false, reserveUsedCents: 50000 },
      { ...projected('2027-02', -100000, 50000), availableCents: 0, reserveCents: 50000, hasIncome: false, reserveUsedCents: 100000 },
    ];
    const { rerender } = render(<NetWorthChart months={months} onSelect={vi.fn()} selectedMonth="2026-12" today={split} />);
    expect(screen.getByText(/Sem renda planejada de jan\/2027 a fev\/2027: a reserva entra em uso em jan\/2027 e cobre as despesas até fev\/2027, quando restariam R\$\s500,00/)).toBeTruthy();
    expect(screen.getAllByTestId('no-income')).toHaveLength(2);
    fireEvent.focus(screen.getByRole('button', { name: /^Janeiro de 2027: .*sem renda planejada$/ }));
    expect(screen.getByTestId('chart-tooltip').textContent).toMatch(/Sem renda planejada.*Usado da reservaR\$\s500,00/);

    const short = [...months.slice(0, 2), { ...months[2], availableCents: -30000, reserveCents: 0 }];
    rerender(<NetWorthChart months={short} onSelect={vi.fn()} selectedMonth="2026-12" today={split} />);
    expect(screen.getByText(/entra em uso em jan\/2027 e não basta em fev\/2027: faltariam R\$\s300,00/)).toBeTruthy();
    expect(screen.queryByText(/O disponível fica negativo/)).toBeNull();
  });

  test('o saldo de cada mês desce abaixo do zero quando falta dinheiro', () => {
    const onSelect = vi.fn();
    render(
      <MonthBalanceChart
        months={[projected('2026-12', 300000, 0), projected('2027-01', -100000, 0)]}
        onSelect={onSelect}
        selectedMonth="2026-12"
      />,
    );
    expect(screen.getByText('1 de 2 meses fecha no negativo.')).toBeTruthy();
    const bar = (button: HTMLElement) => (button.querySelector('[style]') as HTMLElement).style;
    const [december, january] = screen.getAllByRole('button');
    expect([bar(december).bottom, bar(december).height]).toEqual(['25%', '75%']);
    expect([bar(january).bottom, bar(january).height]).toEqual(['0%', '25%']);
    fireEvent.click(january);
    expect(onSelect).toHaveBeenCalledWith('2027-01');
  });
});
