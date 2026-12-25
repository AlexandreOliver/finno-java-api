import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Category } from '../finance/model';
import GoalForm from './components/GoalForm';
import GoalProgressList from './components/GoalProgressList';
import { describeGoal, type GoalProgress } from './model/goal';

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
    const { unmount } = render(<GoalForm categories={categories} onCancel={vi.fn()} onSubmit={onSubmit} />);

    fireEvent.click(screen.getByRole('button', { name: /criar meta/i }));
    expect(screen.getByText(/informe um valor maior que zero/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/categoria/i), { target: { value: 'cat-food' } });
    fireEvent.change(screen.getByLabelText(/gastar no máximo/i), { target: { value: '1.000,00' } });
    fireEvent.click(screen.getByRole('button', { name: /criar meta/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith({
      type: 'SAIDA', categoryId: 'cat-food', period: 'MONTHLY', amountCents: 100000,
    }));
    unmount();

    render(<GoalForm categories={categories} onCancel={vi.fn()} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole('button', { name: 'Receita' }));
    const select = screen.getByLabelText(/categoria/i) as HTMLSelectElement;
    expect(Array.from(select.options).map(option => option.textContent)).toEqual(['Todas as receitas', 'Salário']);
    fireEvent.click(screen.getByRole('button', { name: 'Por ano' }));
    fireEvent.change(screen.getByLabelText(/receber pelo menos/i), { target: { value: '60000' } });
    fireEvent.click(screen.getByRole('button', { name: /criar meta/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith({
      type: 'ENTRADA', categoryId: null, period: 'YEARLY', amountCents: 6000000,
    }));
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
});
