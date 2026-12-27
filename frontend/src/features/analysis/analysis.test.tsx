import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Account, Category } from '../finance/model';
import { FinanceDataProvider } from '../finance/FinanceDataContext';
import AnalysisPage from './pages/AnalysisPage';
import StatisticsPanel from './components/StatisticsPanel';
import SimulatorPage from './pages/SimulatorPage';
import { checkTitle, describeCheck, type SimulationResult, type Statistics } from './model/analysis';

vi.mock('../auth/api/authApi', () => ({ authorizedFetch: vi.fn() }));
const { authorizedFetch } = await import('../auth/api/authApi');
const authorizedFetchMock = vi.mocked(authorizedFetch);

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body } as Response;
}

const bank: Account = {
  id: 'bank', label: 'Conta', type: 'BANK', institutionName: null, balanceCents: 100000, upcomingCents: 0,
  openingBalanceCents: 0, openedOn: '2026-01-01', emergencyReserve: false, countsAsAvailable: false, closingDay: null, dueDay: null,
};
const card: Account = {
  id: 'card', label: 'Nubank', type: 'CREDIT_CARD', institutionName: null, balanceCents: 0, upcomingCents: 0,
  openingBalanceCents: 0, openedOn: '2026-01-01', emergencyReserve: false, countsAsAvailable: false, closingDay: 6, dueDay: 13,
};
const categories: Category[] = [
  { id: 'cat-food', label: 'Alimentação', description: '', appliesTo: 'SAIDA', custom: false, essential: false, color: '#fff' },
  { id: 'cat-salary', label: 'Salário', description: '', appliesTo: 'ENTRADA', custom: false, essential: false, color: '#fff' },
];

afterEach(() => {
  vi.clearAllMocks();
});

describe('análise', () => {
  test('descreve as metas e as comparações', () => {
    expect(checkTitle({ type: 'SAIDA', label: 'Alimentação', period: 'MONTHLY' })).toBe('Gasto com Alimentação');
    expect(checkTitle({ type: 'ENTRADA', label: null, period: 'YEARLY' })).toBe('Receita total no ano');
    expect(describeCheck({ type: 'SAIDA', actualCents: 90000, targetCents: 80000 })).toMatch(/R\$\s900,00 de no máximo R\$\s800,00/);
    expect(describeCheck({ type: 'SAVINGS', actualCents: -1000, targetCents: 5000 })).toMatch(/[−-]R\$\s10,00 de no mínimo R\$\s50,00/);
  });

  test('mostra a tendência do gasto e o custo mínimo com o fôlego da reserva', () => {
    const statistics: Statistics = {
      month: '2026-12', averageMonthlyExpense6Cents: 300000, averageMonths6: 6, averageMonthlyExpense12Cents: 250000,
      averageMonths12: 9, averageMonthlyRevenue12Cents: 0, averageSavingsRate12Percent: null,
      yearToDateExpenseCents: 0, previousYearExpenseCents: 0, reserveCents: 900000, usesReserveAccounts: true, reserveMonths: 3,
      averageMonthlyFixedExpense12Cents: 0, fixedExpenseRate12Percent: null,
      essentialCategories: 2, averageMonthlyEssentialExpense6Cents: 200000, essentialReserveMonths: 4.5,
    };
    const panel = (changes: Partial<Statistics> = {}) => (
      <StatisticsPanel error="" loading={false} onRetry={vi.fn()} statistics={{ ...statistics, ...changes }} />
    );
    const { container, rerender } = render(panel());
    expect(container.textContent).toMatch(/subindo: \+20% contra a média de 9 meses \(R\$\s2\.500,00\)/);
    expect(container.textContent).toMatch(/Custo mínimo mensalR\$\s2\.000,00só o essencial; a reserva cobre 4,5 meses assim/);
    expect(container.textContent).toMatch(/Custo fixo sobre a renda—/);

    rerender(panel({ averageMonthlyExpense6Cents: 200000, usesReserveAccounts: false }));
    expect(container.textContent).toMatch(/caindo: −20% contra/);
    expect(container.textContent).toMatch(/o patrimônio cobre 4,5 meses assim/);
    rerender(panel({ averageMonths6: 3, averageMonths12: 3, essentialReserveMonths: null, averageMonthlyEssentialExpense6Cents: 0 }));
    expect(container.textContent).toMatch(/média de 3 meses, ainda sem tendência/);
    expect(container.textContent).toMatch(/sem gasto nas categorias essenciais/);
  });

  test('a análise mostra os indicadores, e o simulador testa uma compra e destaca a opção recomendada', async () => {
    const simulation: SimulationResult = {
      fromMonth: '2026-12',
      toMonth: '2026-12',
      recommendedInstallments: 2,
      hasGoals: true,
      hasIncome: true,
      noIncomeFrom: '2027-01',
      shortage: null,
      reserveCoversUntil: '2027-05',
      options: [1, 2].map(count => ({
        installments: count,
        amountCents: 50000,
        installmentCents: 50000 / count,
        firstInstallmentCents: 50000 / count,
        lastMonth: count === 1 ? '2026-12' : '2027-01',
        minBalanceCents: 230000,
        minBalanceMonth: '2027-01',
        minAvailableCents: count === 1 ? -20000 : 130000,
        minAvailableMonth: '2027-01',
        usesReserve: count === 1,
        savingsCutCents: count === 1 ? 3000 : 0,
        installmentsWithoutIncome: count - 1,
        uncoveredCents: 0,
        reserveCoversUntil: count === 1 ? '2027-03' : '2027-05',
        extraReserveCents: 50000,
        alreadyBrokenGoals: 1,
        brokenGoals: count === 1
          ? [{ month: '2026-12', goalId: 'g1', type: 'SAIDA' as const, label: null, period: 'MONTHLY' as const, actualCents: 410000, targetCents: 400000 }]
          : [],
        months: [],
      })),
    };
    const statistics = {
      month: '2026-12', averageMonthlyExpense6Cents: 250000, averageMonths6: 6, averageMonthlyExpense12Cents: 240000,
      averageMonths12: 12, averageMonthlyRevenue12Cents: 500000, averageSavingsRate12Percent: 52,
      yearToDateExpenseCents: 2700000, previousYearExpenseCents: 3000000,
      reserveCents: 900000, usesReserveAccounts: true, reserveMonths: 3.6,
      averageMonthlyFixedExpense12Cents: 175000, fixedExpenseRate12Percent: 35,
      essentialCategories: 0, averageMonthlyEssentialExpense6Cents: 0, essentialReserveMonths: null as number | null,
    };
    authorizedFetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url === '/api/v1/accounts') return jsonResponse([bank, card]);
      if (url === '/api/v1/categories') return jsonResponse(categories.map(({ color: _color, ...rest }) => rest));
      if (url.startsWith('/api/v1/goals/progress?')) return jsonResponse([]);
      if (url.startsWith('/api/v1/statistics?')) return jsonResponse(statistics);
      if (method === 'POST' && url.startsWith('/api/v1/analysis/simulation?')) return jsonResponse(simulation);
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const onChooseEssential = vi.fn();
    render(
      <FinanceDataProvider>
        <SimulatorPage now="2026-12-25T10:00" timeZone="America/Sao_Paulo" />
        <AnalysisPage now="2026-12-25T10:00" onChooseEssential={onChooseEssential} timeZone="America/Sao_Paulo" />
      </FinanceDataProvider>,
    );

    expect(await screen.findByText(/ainda não tem metas neste mês/)).toBeTruthy();
    const kpis = await screen.findByRole('region', { name: 'Indicadores' });
    expect(kpis.textContent).toMatch(/Gasto médio mensalR\$\s2\.500,00últimos 6 meses, estável: perto da média de 12 meses \(R\$\s2\.400,00\)/);
    expect(kpis.textContent).toMatch(/Gasto em 2026R\$\s27\.000,00R\$\s30\.000,00 em 2025/);
    expect(kpis.textContent).toMatch(/Taxa de poupança52%/);
    expect(kpis.textContent).toMatch(/Reserva de emergênciaR\$\s9\.000,00cobre 3,6 meses de gasto/);
    expect(kpis.textContent).not.toMatch(/Gasto em 12 meses/);
    expect(kpis.textContent).toMatch(/Custo fixo sobre a renda35%R\$\s1\.750,00 por mês/);
    expect(kpis.textContent).toMatch(/Custo mínimo mensal—Marque quais categorias são essenciais/);
    fireEvent.click(within(kpis).getByRole('button', { name: 'Escolher categorias' }));
    expect(onChooseEssential).toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Valor total'), { target: { value: '500,00' } });
    fireEvent.change(screen.getByLabelText('Testar até'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simular' }));
    expect((await screen.findByText(/é a melhor opção/)).textContent).toMatch(/não atrapalha nenhuma meta/);
    const call = authorizedFetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({
      description: null, amountCents: 50000, cashAmountCents: null, accountId: 'card', categoryId: 'cat-food', date: '2026-12-25', maxInstallments: 2,
    });
    expect(screen.getByText(/1 parcela cai depois de dez\/2026, sem renda planejada\. O que sobra até lá cobre essa parcela/)).toBeTruthy();
    expect(screen.getByText(/Avaliado só em dez\/2026, o último mês com renda planejada\./)).toBeTruthy();
    const options = screen.getByRole('list', { name: 'Opções de parcelamento' });
    expect(options.textContent).toMatch(/1x.*Usa a reserva.*2x.*Recomendada/);
    fireEvent.click(within(options).getByRole('button', { name: /^.*1x/ }));
    expect(options.textContent).toMatch(/dez\/2026 · Gasto total: R\$\s4\.100,00 de no máximo R\$\s4\.000,00/);
    expect(options.textContent).toMatch(/Menor disponível[−-]R\$\s200,00/);
    expect(options.textContent).toMatch(/Só cabe usando a reserva ou os investimentos: faltam R\$\s200,00 no disponível em jan\/2027/);
    expect(options.textContent).toMatch(/sem renda a partir de jan\/2027, você usaria R\$\s500,00 a mais da reserva, e suas despesas ficariam cobertas até mar\/2027, em vez de até mai\/2027/);
    expect(options.textContent).toMatch(/guardaria R\$\s30,00 a menos da meta de poupança/);
    expect(options.textContent).toMatch(/alguma meta já ficaria descumprida 1 vez no período/);

    Object.assign(simulation, { recommendedInstallments: null, shortage: { month: '2026-12', cents: 4591 } });
    fireEvent.click(screen.getByRole('button', { name: 'Simular' }));
    expect(await screen.findByText(/Mesmo sem a compra, já faltam R\$\s45,91 no disponível em dez\/2026/)).toBeTruthy();

    Object.assign(simulation, { shortage: null, hasIncome: false });
    fireEvent.click(screen.getByRole('button', { name: 'Simular' }));
    expect(await screen.findByText(/Avaliado só em dez\/2026, porque não há renda planejada/)).toBeTruthy();
    expect(screen.getByText(/Nenhuma opção cabe no saldo disponível/)).toBeTruthy();
  });
});
