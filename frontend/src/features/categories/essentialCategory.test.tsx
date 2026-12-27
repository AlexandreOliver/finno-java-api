import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { FinanceDataProvider } from '../finance/FinanceDataContext';
import CategoriesPage from './pages/CategoriesPage';

vi.mock('../auth/api/authApi', () => ({ authorizedFetch: vi.fn() }));
const { authorizedFetch } = await import('../auth/api/authApi');
const authorizedFetchMock = vi.mocked(authorizedFetch);

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body } as Response;
}

afterEach(() => {
  vi.clearAllMocks();
});

test('marca uma categoria de despesa como essencial; nas de receita não há a opção (ADR 0040)', async () => {
  let essential = false;
  let fails = true;
  authorizedFetchMock.mockImplementation(async (input, init) => {
    const url = String(input);
    if (url === '/api/v1/accounts') return jsonResponse([]);
    if (url === '/api/v1/categories') {
      return jsonResponse([
        { id: 'home', label: 'Moradia', description: 'Aluguel', appliesTo: 'SAIDA', custom: false, essential },
        // Resposta de uma versão anterior da API, sem o campo.
        { id: 'salary', label: 'Salário', description: '', appliesTo: 'ENTRADA', custom: false },
      ]);
    }
    if (url === '/api/v1/categories/home/essential' && init?.method === 'PUT') {
      if (fails) return jsonResponse({}, 500);
      essential = (JSON.parse(String(init.body)) as { essential: boolean }).essential;
      return jsonResponse({});
    }
    if (url.startsWith('/api/v1/statistics/categories?')) {
      const type = new URL(url, 'http://localhost').searchParams.get('type');
      return jsonResponse({ year: 2026, type, currentMonth: '2026-12', firstMonth: null, categories: [] });
    }
    if (url.startsWith('/api/v1/goals/progress?')) return jsonResponse([]);
    if (url.startsWith('/api/v1/movements?')) {
      return jsonResponse({ items: [], page: 0, size: 100, totalItems: 0, totalPages: 0, totalRevenueCents: 0, totalExpenseCents: 0, totalTransferCents: 0 });
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  render(
    <FinanceDataProvider>
      <CategoriesPage now="2026-12-25T10:00" timeZone="America/Sao_Paulo" />
    </FinanceDataProvider>,
  );

  const option = await screen.findByRole<HTMLInputElement>('checkbox', { name: 'Essencial' });
  expect(option.checked).toBe(false);
  fireEvent.click(option);
  expect(await screen.findByText(/Não foi possível mudar a categoria/)).toBeTruthy();
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Essencial' }).checked).toBe(false);

  fails = false;
  fireEvent.click(screen.getByRole('checkbox', { name: 'Essencial' }));
  expect(await screen.findByText('"Moradia" agora é essencial.')).toBeTruthy();
  await waitFor(() => expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Essencial' }).checked).toBe(true));
  expect(within(screen.getByRole('list', { name: 'Categorias de despesas' })).getByText(/· essencial/)).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Receitas' }));
  expect(await screen.findByRole('heading', { name: 'Salário' })).toBeTruthy();
  expect(screen.queryByRole('checkbox', { name: 'Essencial' })).toBeNull();
});
