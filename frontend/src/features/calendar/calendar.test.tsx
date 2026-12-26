import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { FinanceDataProvider } from '../finance/FinanceDataContext';
import { describeDate, leadingBlanks, type CalendarDay, type DailyBudget } from './model/dailyBudget';
import CalendarPage from './pages/CalendarPage';

vi.mock('../auth/api/authApi', () => ({ authorizedFetch: vi.fn() }));
const { authorizedFetch } = await import('../auth/api/authApi');
const authorizedFetchMock = vi.mocked(authorizedFetch);

const jsonResponse = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response;

function day(month: string, number: number, overrides: Partial<CalendarDay> = {}): CalendarDay {
  return { date: `${month}-${String(number).padStart(2, '0')}`, limitCents: 2000, spentCents: 0, committedCents: 0, entries: [], ...overrides };
}

const december: DailyBudget = {
  month: '2026-12', today: '2026-12-03', incomeCents: 162100, hasSavingsGoal: true, savingsCents: 48630, savingsPercent: 30,
  committedCents: 51000, freeCents: 62470, baseLimitCents: 2015, averageIncomeCents: 5229, averageSpentCents: 1800,
  projectedSavingsCents: 55300,
  days: Array.from({ length: 31 }, (_, index) => {
    if (index === 1) {
      return day('2026-12', 2, {
        limitCents: 2041, spentCents: 6430,
        entries: [{ kind: 'DAILY', description: 'Feira', categoryLabel: 'Alimentação', amountCents: 6430, pending: false, installment: 1, installments: 1 },
          { kind: 'OUTSIDE_EXPENSE', description: 'Conserto', categoryLabel: 'Carro', amountCents: 90000, pending: false, installment: 1, installments: 1 }],
      });
    }
    if (index === 9) {
      return day('2026-12', 10, {
        committedCents: 4510,
        entries: [{ kind: 'COMMITTED', description: 'Tênis', categoryLabel: 'Vestuário', amountCents: 4510, pending: false, installment: 3, installments: 6 }],
      });
    }
    return day('2026-12', index + 1, { limitCents: 1890 });
  }),
};

const january: DailyBudget = {
  ...december, month: '2027-01', hasSavingsGoal: false, savingsCents: 0, savingsPercent: null,
  averageSpentCents: null, projectedSavingsCents: null, days: Array.from({ length: 31 }, (_, index) => day('2027-01', index + 1)),
};

function open(onOpenPlanning = vi.fn()) {
  authorizedFetchMock.mockImplementation(async input => {
    const url = String(input);
    if (url === '/api/v1/accounts' || url === '/api/v1/categories') return jsonResponse([]);
    if (url.startsWith('/api/v1/daily-budget?month=2026-12')) return jsonResponse(december);
    if (url.startsWith('/api/v1/daily-budget?month=2027-01')) return jsonResponse(january);
    throw new Error(`Unexpected request: ${url}`);
  });
  render(
    <FinanceDataProvider>
      <CalendarPage now="2026-12-03T10:00" onOpenPlanning={onOpenPlanning} timeZone="America/Sao_Paulo" />
    </FinanceDataProvider>,
  );
  return onOpenPlanning;
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('calendário de limite diário', () => {
  test('posiciona o dia 1 na semana e descreve a data', () => {
    expect(leadingBlanks('2026-12')).toBe(2);
    expect(leadingBlanks('2026-11')).toBe(0);
    expect(describeDate('2026-12-12')).toBe('Sábado, 12/12');
  });

  test('abre em hoje e mostra o efeito de um dia que passou do limite', async () => {
    open();
    expect(await screen.findByRole('heading', { name: 'Quinta, 03/12' })).toBeTruthy();
    expect(screen.getByText('Limite de hoje')).toBeTruthy();
    expect(screen.getByText(/se você não gastar mais nada hoje, .* fica em R\$\s18,90/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^Quarta, 02\/12, .*passou do limite/ }));
    const panel = within(screen.getByRole('region', { name: 'Quarta, 02/12' }));
    expect(panel.getByText('Feira')).toBeTruthy();
    expect(panel.getByText(/caiu para R\$\s18,90 por dia/)).toBeTruthy();
  });

  test('mostra que a parcela não gasta o limite', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: /^Quinta, 10\/12, .*contas separadas/ }));
    expect(screen.getByText(/parcela 3 de 6 · separado, não gasta o limite/)).toBeTruthy();
  });

  test('num mês futuro não há médias, e sem meta sugere criar uma', async () => {
    const onOpenPlanning = open();
    await screen.findByText('Limite de hoje');
    fireEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
    expect(await screen.findByText('o mês ainda não começou')).toBeTruthy();
    expect(screen.queryByText('Limite de hoje')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /criar uma meta de poupança/i }));
    expect(onOpenPlanning).toHaveBeenCalled();
  });
});
