import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Account, Category } from '../finance/model';
import { FinanceDataProvider } from '../finance/FinanceDataContext';
import AnalysisPage from './pages/AnalysisPage';
import SimulatorPage from './pages/SimulatorPage';
import { checkTitle, describeCheck, type Projection, type SimulationResult } from './model/analysis';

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
  { id: 'cat-food', label: 'Alimentação', description: '', appliesTo: 'SAIDA', custom: false, color: '#fff' },
  { id: 'cat-salary', label: 'Salário', description: '', appliesTo: 'ENTRADA', custom: false, color: '#fff' },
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

  test('o simulador e a análise mostram a projeção, simulam uma compra e destacam a opção recomendada', async () => {
    const projection: Projection = {
      today: '2026-12-25',
      months: [
        {
          month: '2026-12', revenueCents: 500000, expenseCents: 300000, surplusCents: 200000, installmentsCents: 0, endBalanceCents: 300000,
          availableCents: 200000, reserveCents: 80000, investedCents: 20000, plannedSavingsCents: 10000, missingSavingsCents: 0,
          goals: [
            { goalId: 'g1', type: 'SAIDA', label: null, period: 'MONTHLY', actualCents: 300000, targetCents: 400000, met: true },
            { goalId: 'g2', type: 'EMERGENCY_RESERVE', label: null, period: 'MONTHLY', actualCents: 80000, targetCents: 600000, met: false },
          ],
        },
        {
          month: '2027-01', revenueCents: 500000, expenseCents: 520000, surplusCents: -20000, installmentsCents: 0, endBalanceCents: 280000,
          availableCents: 170000, reserveCents: 90000, investedCents: 20000, plannedSavingsCents: 10000, missingSavingsCents: 5000,
          goals: [
            { goalId: 'g1', type: 'SAIDA', label: null, period: 'MONTHLY', actualCents: 520000, targetCents: 400000, met: false },
            { goalId: null, type: 'SAVINGS', label: null, period: 'MONTHLY', actualCents: 10000, targetCents: 15000, met: false },
          ],
        },
      ],
    };
    const simulation: SimulationResult = {
      fromMonth: '2026-12',
      toMonth: '2027-11',
      recommendedInstallments: 2,
      hasGoals: true,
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
      last12MonthsExpenseCents: 2880000, yearToDateExpenseCents: 2700000, previousYearExpenseCents: 3000000,
      reserveCents: 900000, usesReserveAccounts: true, reserveMonths: 3.6,
    };
    authorizedFetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url === '/api/v1/accounts') return jsonResponse([bank, card]);
      if (url === '/api/v1/categories') return jsonResponse(categories.map(({ color: _color, ...rest }) => rest));
      if (url.startsWith('/api/v1/goals/progress?')) return jsonResponse([]);
      if (url.startsWith('/api/v1/analysis/projection?')) return jsonResponse(projection);
      if (url.startsWith('/api/v1/statistics?')) return jsonResponse(statistics);
      if (method === 'POST' && url.startsWith('/api/v1/analysis/simulation?')) return jsonResponse(simulation);
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    render(
      <FinanceDataProvider>
        <SimulatorPage now="2026-12-25T10:00" timeZone="America/Sao_Paulo" />
        <AnalysisPage now="2026-12-25T10:00" timeZone="America/Sao_Paulo" />
      </FinanceDataProvider>,
    );

    expect(await screen.findByText(/ainda não tem metas neste mês/)).toBeTruthy();
    const months = await screen.findByRole('list', { name: 'Meses da projeção' });
    expect(months.textContent).toMatch(/Dezembro de 2026.*Tudo certo.*Janeiro de 2027.*2 metas não cumpridas/);
    expect(String(authorizedFetchMock.mock.calls.find(([url]) => String(url).includes('projection'))?.[0]))
      .toBe('/api/v1/analysis/projection?from=2026-12&months=12&timeZone=America%2FSao_Paulo');
    const kpis = await screen.findByRole('region', { name: 'Indicadores' });
    expect(kpis.textContent).toMatch(/Gasto médio \(6 meses\)R\$\s2\.500,00os 6 meses anteriores/);
    expect(kpis.textContent).toMatch(/Gasto em 2026R\$\s27\.000,00R\$\s30\.000,00 em 2025/);
    expect(kpis.textContent).toMatch(/Taxa de poupança52%/);
    expect(kpis.textContent).toMatch(/Reserva de emergênciaR\$\s9\.000,00cobre 3,6 meses de gasto/);
    fireEvent.click(within(months).getByRole('button', { name: /Janeiro de 2027/ }));
    expect(months.textContent).toMatch(/A meta de poupança não cabe neste mês: faltam R\$\s50,00/);
    expect(months.textContent).toMatch(/Gasto total: não cumpridaR\$\s5\.200,00 de no máximo R\$\s4\.000,00/);

    fireEvent.change(screen.getByLabelText('Valor total'), { target: { value: '500,00' } });
    fireEvent.change(screen.getByLabelText('Testar até'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simular' }));
    expect((await screen.findByText(/é a melhor opção/)).textContent).toMatch(/não atrapalha nenhuma meta/);
    const call = authorizedFetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({
      description: null, amountCents: 50000, cashAmountCents: null, accountId: 'card', categoryId: 'cat-food', date: '2026-12-25', maxInstallments: 2,
    });
    const options = screen.getByRole('list', { name: 'Opções de parcelamento' });
    expect(options.textContent).toMatch(/1x.*Usa a reserva.*2x.*Recomendada/);
    fireEvent.click(within(options).getByRole('button', { name: /^.*1x/ }));
    expect(options.textContent).toMatch(/dez\/2026 · Gasto total: R\$\s4\.100,00 de no máximo R\$\s4\.000,00/);
    expect(options.textContent).toMatch(/Menor disponível[−-]R\$\s200,00/);
    expect(options.textContent).toMatch(/Só cabe usando a reserva ou os investimentos: faltam R\$\s200,00 no disponível em jan\/2027/);
    expect(options.textContent).toMatch(/guardaria R\$\s30,00 a menos da meta de poupança/);
    expect(options.textContent).toMatch(/alguma meta já ficaria descumprida 1 vez no período/);
  });
});
