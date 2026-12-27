import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { BalancePoint } from '../model/summary';
import BalanceChart from './BalanceChart';

const point = (month: string, balanceCents: number, availableCents = balanceCents): BalancePoint => ({
  month, balanceCents, availableCents, reserveCents: balanceCents - availableCents, investedCents: 0,
});

describe('BalanceChart', () => {
  test('mostra só os meses com patrimônio ou disponível', () => {
    const { container } = render(
      <BalanceChart divided points={[point('2026-08', 0), point('2026-09', 0), point('2026-10', 50000, 0), point('2026-11', 80000), point('2026-12', 90000)]} />,
    );
    expect(screen.queryByText('ago')).toBeNull();
    expect(screen.queryByText('set')).toBeNull();
    // Só com reserva, o mês tem algo: fica no gráfico.
    expect(screen.getByText('out')).toBeTruthy();
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/em out para .* em dez/);

    // No primeiro mês mostrado, a variação é sobre o mês zerado que ficou de fora.
    const chart = screen.getByRole('group');
    ['ArrowLeft', 'ArrowLeft', 'ArrowLeft'].forEach(key => fireEvent.keyDown(chart, { key }));
    expect(screen.getByRole('status').textContent).toMatch(/Outubro de 2026.*\+\s?R\$\s500,00 no mês/);
    expect(container.textContent).not.toMatch(/Setembro/);
  });

  test('some com menos de dois meses com saldo', () => {
    const { container } = render(<BalanceChart points={[point('2026-11', 0), point('2026-12', 90000)]} />);
    expect(container.innerHTML).toBe('');
  });
});
