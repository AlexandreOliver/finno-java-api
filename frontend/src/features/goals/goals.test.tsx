import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Category } from '../finance/model';
import { FinanceDataProvider } from '../finance/FinanceDataContext';
import GoalForm from './components/GoalForm';
import GoalsPanel from './components/GoalsPanel';
import GoalProgressList from './components/GoalProgressList';
import GoalsOverview from './components/GoalsOverview';
import { describeGoal, describeTarget, describeValidity, type GoalProgress } from './model/goal';

vi.mock('../auth/api/authApi', () => ({ authorizedFetch: vi.fn() }));
const { authorizedFetch } = await import('../auth/api/authApi');
const authorizedFetchMock = vi.mocked(authorizedFetch);

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body } as Response;
}

const categories: Category[] = [
  { id: 'cat-food', label: 'Alimentação', description: '', appliesTo: 'SAIDA', custom: false, essential: false, color: '#fff' },
  { id: 'cat-salary', label: 'Salário', description: '', appliesTo: 'ENTRADA', custom: false, essential: false, color: '#fff' },
];

const progress = (overrides: Partial<GoalProgress>): GoalProgress => ({
  goalId: 'g1', type: 'SAIDA', categoryId: 'cat-food', categoryLabel: 'Alimentação', period: 'MONTHLY', amountCents: 100000,
  percent: null, months: null, targetCents: overrides.amountCents ?? 100000, baseCents: null,
  periodStart: '2026-12-01', periodEnd: '2026-12-31', realizedCents: 30000, pendingCents: 0, status: 'WITHIN',
  usesReserveAccounts: false, reserveComplete: false, estimatedCompletion: null, ...overrides,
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
      type: 'SAIDA', categoryId: 'cat-food', period: 'MONTHLY', amountCents: 100000, percent: null, months: null, month: '2026-12', onlyThisPeriod: false,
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
      type: 'ENTRADA', categoryId: null, period: 'YEARLY', amountCents: 6000000, percent: null, months: null, month: '2026-12', onlyThisPeriod: true,
    }));
  });

  test('muda o valor de uma meta só no mês ou dele em diante', async () => {
    const onSubmit = vi.fn().mockResolvedValue('');
    const goal = {
      id: 'g1', type: 'SAIDA' as const, categoryId: 'cat-food', categoryLabel: 'Alimentação', period: 'MONTHLY' as const,
      amountCents: 80000, percent: null, months: null, startsOn: '2026-10', endsOn: null,
    };
    render(<GoalForm categories={categories} editing={goal} month="2027-01" onCancel={vi.fn()} onSubmit={onSubmit} />);
    expect(screen.getByText(/^No máximo R\$\s800,00 por mês, desde out\/2026$/)).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Tipo da meta' })).toBeNull();

    fireEvent.change(screen.getByLabelText(/gastar no máximo/i), { target: { value: '1.200,00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Só em jan/2027' }));
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith({ amountCents: 120000, percent: null, months: null, month: '2027-01', scope: 'ONLY_THIS' }));
  });

  test('descreve a vigência', () => {
    expect(describeValidity({ period: 'MONTHLY', startsOn: '2026-12', endsOn: null })).toBe('desde dez/2026');
    expect(describeValidity({ period: 'MONTHLY', startsOn: '2027-01', endsOn: '2027-01' })).toBe('só em jan/2027');
    expect(describeValidity({ period: 'MONTHLY', startsOn: '2026-12', endsOn: '2027-03' })).toBe('de dez/2026 a mar/2027');
    expect(describeValidity({ period: 'YEARLY', startsOn: '2026-01', endsOn: '2028-01' })).toBe('de 2026 a 2028');
  });

  test('cria uma meta de poupança em percentual do salário e uma de reserva em meses', async () => {
    const onSubmit = vi.fn().mockResolvedValue('');
    const { unmount } = render(<GoalForm categories={categories} month="2026-12" onCancel={vi.fn()} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole('button', { name: 'Poupança' }));
    expect(screen.queryByRole('group', { name: 'Período' })).toBeNull();
    fireEvent.change(screen.getByLabelText(/sobre as receitas de/i), { target: { value: 'cat-salary' } });
    fireEvent.change(screen.getByLabelText(/quantos %/i), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: /criar meta/i }));
    expect(screen.getByText(/percentual inteiro de 1 a 100/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/quantos %/i), { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: /criar meta/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith({
      type: 'SAVINGS', categoryId: 'cat-salary', period: 'MONTHLY', amountCents: null, percent: 30, months: null, month: '2026-12', onlyThisPeriod: false,
    }));
    unmount();

    render(<GoalForm categories={categories} month="2026-12" onCancel={vi.fn()} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole('button', { name: 'Reserva' }));
    expect(screen.queryByLabelText(/categoria/i)).toBeNull();
    expect((screen.getByLabelText(/quantos meses do gasto médio/i) as HTMLInputElement).value).toBe('6');
    fireEvent.click(screen.getByRole('button', { name: /criar meta/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith({
      type: 'EMERGENCY_RESERVE', categoryId: null, period: 'MONTHLY', amountCents: null, percent: null, months: 6, month: '2026-12', onlyThisPeriod: false,
    }));
    fireEvent.click(screen.getByRole('button', { name: 'Valor' }));
    fireEvent.change(screen.getByLabelText(/ter guardado pelo menos/i), { target: { value: '15.000,00' } });
    fireEvent.click(screen.getByRole('button', { name: /criar meta/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({
      type: 'EMERGENCY_RESERVE', amountCents: 1500000, months: null,
    })));
  });

  test('mostra a base da poupança e a previsão da reserva', () => {
    render(
      <GoalProgressList
        goals={[
          progress({
            goalId: 's', type: 'SAVINGS', categoryLabel: 'Salário', amountCents: null, percent: 30, targetCents: 150000,
            baseCents: 500000, realizedCents: 100000, status: 'ON_TRACK', usesReserveAccounts: true,
          }),
          progress({
            goalId: 'r', type: 'EMERGENCY_RESERVE', categoryId: null, categoryLabel: null, amountCents: null, months: 6,
            targetCents: 1500000, baseCents: 250000, realizedCents: 900000, status: 'BELOW', usesReserveAccounts: false,
            estimatedCompletion: '2027-06',
          }),
        ]}
        label="Progresso"
      />,
    );
    const items = within(screen.getByRole('list', { name: 'Progresso' })).getAllByRole('listitem');
    expect(items[0].textContent).toMatch(/Poupança do Salário.*no mês.*R\$\s1\.000,00 de R\$\s1\.500,00.*faltam R\$\s500,00.*30% de R\$\s5\.000,00 de Salário/);
    expect(items[1].textContent).toMatch(/Reserva de emergência.*Abaixo.*R\$\s9\.000,00 de R\$\s15\.000,00/);
    expect(items[1].textContent).toMatch(/6 × gasto médio de R\$\s2\.500,00.*completa em jun\/2027.*usa o patrimônio total/);
  });

  test('com a reserva completa, sugere mudar o destino do que se guarda', () => {
    render(
      <GoalProgressList
        goals={[
          progress({ goalId: 's', type: 'SAVINGS', usesReserveAccounts: true, reserveComplete: true }),
          progress({ goalId: 'r', type: 'EMERGENCY_RESERVE', status: 'REACHED', usesReserveAccounts: true, reserveComplete: true }),
        ]}
        label="Progresso"
      />,
    );
    const items = within(screen.getByRole('list', { name: 'Progresso' })).getAllByRole('listitem');
    expect(items[0].textContent).toMatch(/conta também o que vai para investimentos/);
    expect(items[1].textContent).toMatch(/pode ir para um investimento/);
  });

  test('na visão geral, omite a legenda, o "no mês" e os textos de apoio da poupança e da reserva', async () => {
    authorizedFetchMock.mockImplementation(async input => {
      const url = String(input);
      if (url === '/api/v1/accounts') return jsonResponse([]);
      if (url === '/api/v1/categories') return jsonResponse([]);
      if (url.startsWith('/api/v1/goals/progress?')) {
        return jsonResponse([
          progress({ goalId: 'm', pendingCents: 20000 }),
          progress({ goalId: 'y', period: 'YEARLY' }),
          progress({ goalId: 'r', type: 'EMERGENCY_RESERVE', categoryId: null, categoryLabel: null, months: 6, baseCents: 250000 }),
          progress({ goalId: 'x', realizedCents: 120000, status: 'EXCEEDED' }),
          progress({
            goalId: 's', type: 'SAVINGS', percent: 30, baseCents: 500000, realizedCents: 100000, status: 'REACHED',
            usesReserveAccounts: true, reserveComplete: true,
          }),
        ]);
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    const { container } = render(
      <FinanceDataProvider><GoalsOverview compact month="2026-12" timeZone="America/Sao_Paulo" /></FinanceDataProvider>,
    );
    const items = within(await screen.findByRole('list', { name: 'Progresso das metas' })).getAllByRole('listitem');
    expect(items[0].textContent).not.toMatch(/no mês/);
    expect(items[1].textContent).toMatch(/no ano/);
    expect(items[2].textContent).not.toMatch(/gasto médio/);
    expect(container.textContent).not.toMatch(/em cor clara/);
    // O aro mostra o percentual; embaixo, o que falta; ao lado, o nome e o valor da meta.
    expect(items[0].textContent).toMatch(/30%.*restam R\$\s700,00.*Gasto com Alimentação.*Meta: R\$\s1\.000,00/);
    expect(within(items[0]).getByRole('img', { name: /30% da meta: R\$\s300,00 de R\$\s1\.000,00, mais R\$\s200,00 planejado/ })).toBeTruthy();
    expect(items[3].textContent).toMatch(/^100%.*passou R\$\s200,00.*Estourada/);
    expect(items[4].textContent).toMatch(/100%.*cumprida/);
    expect(items[4].textContent).not.toMatch(/passou|faltam/);
    expect(items[4].textContent).not.toMatch(/30% de|reserva completa/);
  });

  test('só diz que passou quando o valor ultrapassa a meta', () => {
    render(
      <GoalProgressList
        goals={[
          progress({ goalId: 'a', type: 'SAVINGS', targetCents: 100000, realizedCents: 100000, status: 'REACHED' }),
          progress({ goalId: 'b', type: 'SAVINGS', targetCents: 100000, realizedCents: 120000, status: 'REACHED' }),
          progress({ goalId: 'c', targetCents: 100000, realizedCents: 100000 }),
        ]}
        label="Progresso"
      />,
    );
    const items = within(screen.getByRole('list', { name: 'Progresso' })).getAllByRole('listitem');
    expect(items[0].textContent).not.toMatch(/passou|faltam/);
    expect(items[1].textContent).toMatch(/passou R\$\s200,00/);
    expect(items[2].textContent).not.toMatch(/passou/);
  });

  test('descreve o alvo de cada tipo de meta', () => {
    const base = { categoryLabel: null, period: 'MONTHLY' as const, amountCents: null, percent: null, months: null };
    expect(describeTarget({ ...base, type: 'SAVINGS', percent: 30 })).toBe('Guardar 30% das receitas por mês');
    expect(describeTarget({ ...base, type: 'SAVINGS', amountCents: 100000 })).toMatch(/^Guardar R\$\s1\.000,00 por mês$/);
    expect(describeTarget({ ...base, type: 'EMERGENCY_RESERVE', months: 6 })).toBe('6 meses do gasto médio');
    expect(describeGoal({ type: 'SAVINGS', categoryLabel: 'Salário' })).toBe('Poupança do Salário');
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
      percent: null, months: null, startsOn: '2026-10', endsOn: null,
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
