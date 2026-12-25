import { render, screen, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import CategoryBreakdown, { topWithOthers } from './CategoryBreakdown';

const entry = (index: number, totalCents: number) => ({
  category: { id: `c${index}`, label: `Categoria ${index}`, color: '#fff' },
  totalCents,
});

describe('despesas por categoria na visão geral', () => {
  test('mostra as 10 maiores e soma as demais em Outros', () => {
    const entries = Array.from({ length: 13 }, (_, index) => entry(index + 1, (index + 1) * 1000));
    render(<CategoryBreakdown entries={entries} totalCents={91000} />);
    const items = within(screen.getByRole('list', { name: 'Despesas por categoria' })).getAllByRole('listitem');
    expect(items).toHaveLength(11);
    expect(items[0].textContent).toMatch(/Categoria 13.*R\$\s130,00/);
    expect(items[10].textContent).toMatch(/Outros \(3\).*R\$\s60,00/);
  });

  test('sem Outros quando há até 10 categorias', () => {
    const rows = topWithOthers(Array.from({ length: 10 }, (_, index) => entry(index, 500)));
    expect(rows).toHaveLength(10);
    expect(rows.some(row => row.category.label === 'Outros')).toBe(false);
  });
});
