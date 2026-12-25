import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Category } from '../finance/model';
import { FinanceDataProvider } from '../finance/FinanceDataContext';
import GoalForm from './components/GoalForm';
import GoalsPanel from './components/GoalsPanel';
import GoalProgressList from './components/GoalProgressList';
import { describeGoal, describeValidity, type GoalProgress } from './model/goal';

vi.mock('../auth/api/authApi', () => ({ authorizedFetch: vi.fn() }));
const { authorizedFetch } = await import('../auth/api/authApi');
const authorizedFetchMock = vi.mocked(authorizedFetch);

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body } as Response;
}

const categories: Category[] = [
  { id: 'cat-food', label: 'Alimentação', description: '', appliesTo: 'SAIDA', custom: false, color: '#fff' },
  { id: 'cat-salary', label: 'Salário', description: '', appliesTo: 'ENTRADA', custom: false, color: '#fff' },
];

const progress = (overrides: Partial<GoalProgress>): GoalProgress => ({
  goalId: 'g1', type: 'SAIDA', categoryId: 'cat-food', categoryLabel: 'Alimentação', period: 'MONTHLY', amountCents: 100000,
  periodStart: '2026-12-01', periodEnd: '2026-12-31', realizedCents: 30000, pendingCents: 0, status: 'WITHIN', ...overrides,
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('metas', () => {
  test('descreve a meta', () => {
    expect(describeGoal({ type: 'SAIDA', categoryLabel: 'Alimentação' })).toBe('Gasto com Alimentação');
    expect(describeGoal({ type: 'ENTRADA', categoryLabel: null })).toBe('Receita total');
  });

  test('cria uma meta de gasto por categoria e uma de receita total por ano', async () => {
    const onSubmit = vi.fn().mockResolvedValue('');
    const { unmount } = render(<GoalForm categories={categories} month="2026-12" onCancel={vi.fn()} onSubmit={onSubmit} />);

    fireEvent.click(screen.getByRole('button', { name: /criar meta/i }));
    expect(screen.getByText(/informe um valor maior que zero/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/categoria/i), { target: { value: 'cat-food' } });
    fireEvent.change(screen.getByLabelText(/gastar no máximo/i), { target: { value: '1.000,00' } });
    fireEvent.click(screen.getByRole('button', { name: /criar meta/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith({
      type: 'SAIDA', categoryId: 'cat-food', period: 'MONTHLY', amountCents: 100000, month: '2026-12', onlyThisPeriod: false,
    }));
    unmount();

    render(<GoalForm categories={categories} month="2026-12" onCancel={vi.fn()} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole('button', { name: 'Receita' }));
    const select = screen.getByLabelText(/categoria/i) as HTMLSelectElement;
    expect(Array.from(select.options).map(option => option.textContent)).toEqual(['Todas as receitas', 'Salário']);
    fireEvent.click(screen.getByRole('button', { name: 'Por ano' }));
    fireEvent.click(screen.getByRole('button', { name: 'Só em 2026' }));
    fireEvent.change(screen.getByLabelText(/receber pelo menos/i), { target: { value: '60000' } });
    fireEvent.click(screen.getByRole('button', { name: /criar meta/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith({
      type: 'ENTRADA', categoryId: null, period: 'YEARLY', amountCents: 6000000, month: '2026-12', onlyThisPeriod: true,
    }));
  });

  test('muda o valor de uma meta só no mês ou dele em diante', async () => {
    const onSubmit = vi.fn().mockResolvedValue('');
    const goal = {
      id: 'g1', type: 'SAIDA' as const, categoryId: 'cat-food', categoryLabel: 'Alimentação', period: 'MONTHLY' as const,
      amountCents: 80000, startsOn: '2026-10', endsOn: null,
    };
    render(<GoalForm categories={categories} editing={goal} month="2027-01" onCancel={vi.fn()} onSubmit={onSubmit} />);
    expect(screen.getByText('Por mês, desde out/2026')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Tipo da meta' })).toBeNull();

    fireEvent.change(screen.getByLabelText(/gastar no máximo/i), { target: { value: '1.200,00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Só em jan/2027' }));
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith({ amountCents: 120000, month: '2027-01', scope: 'ONLY_THIS' }));
  });

  test('descreve a vigência', () => {
    expect(describeValidity({ period: 'MONTHLY', startsOn: '2026-12', endsOn: null })).toBe('desde dez/2026');
    expect(describeValidity({ period: 'MONTHLY', startsOn: '2027-01', endsOn: '2027-01' })).toBe('só em jan/2027');
    expect(describeValidity({ period: 'MONTHLY', startsOn: '2026-12', endsOn: '2027-03' })).toBe('de dez/2026 a mar/2027');
    expect(describeValidity({ period: 'YEARLY', startsOn: '2026-01', endsOn: '2028-01' })).toBe('de 2026 a 2028');
  });

  test('mostra quanto resta, quanto passou e o que está planejado', () => {
    render(
      <GoalProgressList
        goals={[
          progress({ pendingCents: 80000, status: 'AT_RISK' }),
          progress({ goalId: 'g2', categoryId: null, categoryLabel: null, realizedCents: 120000, status: 'EXCEEDED' }),
          progress({ goalId: 'g3', type: 'ENTRADA', categoryId: null, categoryLabel: null, period: 'YEARLY', amountCents: 500000, realizedCents: 480000, status: 'BELOW' }),
        ]}
        label="Progresso"
      />,
    );
    const items = within(screen.getByRole('list', { name: 'Progresso' })).getAllByRole('listitem');
    expect(items[0].textContent).toMatch(/Gasto com Alimentação.*Em risco.*restam R\$\s700,00.*\+ R\$\s800,00 planejado/);
    expect(items[1].textContent).toMatch(/Gasto total.*Estourada.*passou R\$\s200,00/);
    expect(items[2].textContent).toMatch(/Receita total.*no ano.*Abaixo.*faltam R\$\s200,00/);
  });

  test('no Planejamento, lista as metas do mês e tira uma só daquele mês', async () => {
    let goals = [{
      id: 'g1', type: 'SAIDA', categoryId: 'cat-food', categoryLabel: 'Alimentação', period: 'MONTHLY', amountCents: 80000,
      startsOn: '2026-10', endsOn: null,
    }];
    authorizedFetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url === '/api/v1/accounts') return jsonResponse([]);
      if (url === '/api/v1/categories') return jsonResponse(categories.map(({ color: _color, ...rest }) => rest));
      if (method === 'GET' && url.startsWith('/api/v1/goals?')) return jsonResponse(url.includes('2026-12') ? goals : []);
      if (method === 'GET' && url.startsWith('/api/v1/goals/progress?')) {
        return jsonResponse(url.includes('2026-12') ? goals.map(goal => progress({ goalId: goal.id })) : []);
      }
      if (method === 'DELETE') {
        goals = [];
        return { ok: true, status: 204, json: async () => null } as Response;
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    render(<FinanceDataProvider><GoalsPanel initialMonth="2026-12" timeZone="America/Sao_Paulo" /></FinanceDataProvider>);
    const list = await screen.findByRole('list', { name: 'Metas' });
    expect(list.textContent).toMatch(/Gasto com Alimentação.*Dentro da meta.*R\$\s300,00 de R\$\s1\.000,00/);
    expect(list.textContent).not.toMatch(/desde out/);
    fireEvent.click(screen.getByRole('button', { name: 'Opções da meta Gasto com Alimentação' }));
    expect(screen.getByRole('group', { name: 'Opções da meta Gasto com Alimentação' }).textContent).toMatch(/No máximo R\$\s800,00 por mês, desde out\/2026.*Editar.*Tirar/);

    fireEvent.click(screen.getByRole('button', { name: /Tirar$/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Tirar só de dez/2026' }));
    expect(await screen.findByText('"Gasto com Alimentação" não vale mais em dez/2026.')).toBeTruthy();
    const call = authorizedFetchMock.mock.calls.find(([, init]) => init?.method === 'DELETE');
    expect(String(call?.[0])).toBe('/api/v1/goals/g1?month=2026-12&scope=ONLY_THIS');

    fireEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
    await waitFor(() => expect(authorizedFetchMock.mock.calls.some(([url]) => String(url) === '/api/v1/goals?month=2027-01')).toBe(true));
  });
});
