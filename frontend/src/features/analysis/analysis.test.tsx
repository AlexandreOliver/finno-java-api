import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Account, Category } from '../finance/model';
import { FinanceDataProvider } from '../finance/FinanceDataContext';
import CriterionForm from './components/CriterionForm';
import AnalysisPage from './pages/AnalysisPage';
import SimulatorPage from './pages/SimulatorPage';
import { describeCriterion, describeItem, type Criterion, type Projection, type SimulationResult } from './model/analysis';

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

const criterion = (overrides: Partial<Criterion>): Criterion => ({
  id: 'c1', kind: 'MIN_SURPLUS', required: true, amountCents: 0, percent: null, months: null, accountId: null, accountLabel: null, ...overrides,
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('análise', () => {
  test('descreve os critérios e as comparações', () => {
    expect(describeCriterion(criterion({}))).toMatch(/Receitas − despesas ≥ R\$\s0,00/);
    expect(describeCriterion(criterion({ kind: 'MIN_RESERVE', amountCents: null, months: 3 }))).toBe('Reserva ≥ 3 meses do gasto médio');
    expect(describeCriterion(criterion({ kind: 'MAX_INSTALLMENT_LOAD', amountCents: null, percent: 30 }))).toBe('Parcelas ≤ 30% da receita');
    expect(describeCriterion(criterion({ kind: 'CARD_INVOICE_CEILING', amountCents: 150000, accountLabel: 'Nubank' }))).toMatch(/Fatura do Nubank ≤ R\$\s1\.500,00/);
    expect(describeItem('MIN_SURPLUS', { actualCents: -1000, limitCents: 0 })).toMatch(/[−-]R\$\s10,00 de no mínimo R\$\s0,00/);
    expect(describeItem('CATEGORY_GOALS', { actualCents: 90000, limitCents: 80000 })).toMatch(/R\$\s900,00 de no máximo R\$\s800,00/);
  });

  test('o formulário oferece só os tipos que faltam e pede os parâmetros de cada um', async () => {
    const onSubmit = vi.fn().mockResolvedValue(null);
    const existing = [criterion({}), criterion({ id: 'c2', kind: 'CARD_INVOICE_CEILING', amountCents: 100000, accountId: 'card', accountLabel: 'Nubank' })];
    render(<CriterionForm cards={[card]} criteria={existing} onCancel={vi.fn()} onSubmit={onSubmit} />);

    const kinds = screen.getByLabelText('Tipo') as HTMLSelectElement;
    const offered = Array.from(kinds.options).map(option => option.textContent);
    expect(offered).not.toContain('Sobra mínima no mês');
    expect(offered).not.toContain('Teto da fatura');
    expect(offered[0]).toBe('Reserva mínima');

    // Reserva em meses, como obrigatório por padrão.
    fireEvent.change(screen.getByLabelText(/quantos meses/i), { target: { value: '6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Desejável' }));
    fireEvent.click(screen.getByRole('button', { name: /criar critério/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith({
      kind: 'MIN_RESERVE', required: false, amountCents: null, percent: null, months: 6, accountId: null,
    }));

    fireEvent.change(kinds, { target: { value: 'MAX_INSTALLMENT_LOAD' } });
    fireEvent.change(screen.getByLabelText(/parcelas de no máximo/i), { target: { value: '150' } });
    fireEvent.click(screen.getByRole('button', { name: /criar critério/i }));
    expect(screen.getByRole('alert').textContent).toMatch(/de 1 a 100/);
    fireEvent.change(screen.getByLabelText(/parcelas de no máximo/i), { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: /criar critério/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith({
      kind: 'MAX_INSTALLMENT_LOAD', required: false, amountCents: null, percent: 30, months: null, accountId: null,
    }));
  });

  test('o simulador e a análise mostram a projeção, simulam uma compra e destacam a opção recomendada', async () => {
    const projection: Projection = {
      today: '2026-12-25',
      months: [
        {
          month: '2026-12', revenueCents: 500000, expenseCents: 300000, surplusCents: 200000, installmentsCents: 0, endBalanceCents: 300000,
          availableCents: 200000, reserveCents: 80000, investedCents: 20000, plannedSavingsCents: 10000, missingSavingsCents: 0,
          checks: [{ criterionId: 'c1', kind: 'MIN_SURPLUS', required: true, passed: true, items: [{ label: null, actualCents: 200000, limitCents: 0, passed: true }] }],
        },
        {
          month: '2027-01', revenueCents: 500000, expenseCents: 520000, surplusCents: -20000, installmentsCents: 0, endBalanceCents: 280000,
          availableCents: 170000, reserveCents: 90000, investedCents: 20000, plannedSavingsCents: 10000, missingSavingsCents: 5000,
          checks: [{ criterionId: 'c1', kind: 'MIN_SURPLUS', required: true, passed: false, items: [{ label: null, actualCents: -20000, limitCents: 0, passed: false }] }],
        },
      ],
    };
    const simulation: SimulationResult = {
      fromMonth: '2026-12',
      toMonth: '2027-11',
      recommendedInstallments: 2,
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
        passesRequired: count === 2,
        newRequiredFailures: count === 1 ? 1 : 0,
        newDesirableFailures: 0,
        existingFailures: 1,
        failures: count === 1
          ? [{ month: '2026-12', criterionId: 'c1', kind: 'MIN_SURPLUS' as const, required: true, label: null, actualCents: -10000, limitCents: 0 }]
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
      if (url === '/api/v1/criteria') return jsonResponse([criterion({})]);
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

    const criteria = await screen.findByRole('list', { name: 'Critérios' });
    expect(criteria.textContent).toMatch(/Sobra mínima no mês.*Obrigatório/);
    const months = await screen.findByRole('list', { name: 'Meses da projeção' });
    expect(months.textContent).toMatch(/Dezembro de 2026.*Tudo certo.*Janeiro de 2027.*1 obrigatório falha/);
    expect(String(authorizedFetchMock.mock.calls.find(([url]) => String(url).includes('projection'))?.[0]))
      .toBe('/api/v1/analysis/projection?from=2026-12&months=12&timeZone=America%2FSao_Paulo');
    const kpis = await screen.findByRole('region', { name: 'Indicadores' });
    expect(kpis.textContent).toMatch(/Gasto médio \(6 meses\)R\$\s2\.500,00os 6 meses anteriores/);
    expect(kpis.textContent).toMatch(/Gasto em 2026R\$\s27\.000,00R\$\s30\.000,00 em 2025/);
    expect(kpis.textContent).toMatch(/Taxa de poupança52%/);
    expect(kpis.textContent).toMatch(/Reserva de emergênciaR\$\s9\.000,00cobre 3,6 meses de gasto/);
    fireEvent.click(within(months).getByRole('button', { name: /Janeiro de 2027/ }));
    expect(months.textContent).toMatch(/A meta de poupança não cabe neste mês: faltam R\$\s50,00/);
    expect(months.textContent).toMatch(/[−-]R\$\s200,00 de no mínimo R\$\s0,00/);

    fireEvent.change(screen.getByLabelText('Valor total'), { target: { value: '500,00' } });
    fireEvent.change(screen.getByLabelText('Testar até'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simular' }));
    expect(await screen.findByText(/é a melhor opção/)).toBeTruthy();
    const call = authorizedFetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({
      description: null, amountCents: 50000, cashAmountCents: null, accountId: 'card', categoryId: 'cat-food', date: '2026-12-25', maxInstallments: 2,
    });
    const options = screen.getByRole('list', { name: 'Opções de parcelamento' });
    expect(options.textContent).toMatch(/1x.*Descartada.*2x.*Recomendada/);
    fireEvent.click(within(options).getByRole('button', { name: /^.*1x/ }));
    expect(options.textContent).toMatch(/dez\/2026 · Sobra mínima no mês: [−-]R\$\s100,00 de no mínimo R\$\s0,00 · obrigatório/);
    expect(options.textContent).toMatch(/Menor disponível[−-]R\$\s200,00/);
    expect(options.textContent).toMatch(/Só cabe usando a reserva ou os investimentos: faltam R\$\s200,00 no disponível em jan\/2027/);
    expect(options.textContent).toMatch(/guardaria R\$\s30,00 a menos da meta de poupança/);
    expect(options.textContent).toMatch(/1 falha já existia sem a compra/);
  });
});
