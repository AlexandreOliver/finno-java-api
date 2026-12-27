import { describe, expect, test } from 'vitest';
import {
  averageBefore,
  buildRanking,
  changeText,
  changeTone,
  elapsedMonths,
  indexOf,
  type CategoryStatistics,
} from './model/categoryStatistics';

const months = (values: Record<number, number>) => Array.from({ length: 24 }, (_, index) => values[index] ?? 0);

const stats: CategoryStatistics = {
  year: 2026,
  type: 'SAIDA',
  currentMonth: '2026-12',
  firstMonth: '2026-08',
  categories: [
    // ago a nov de 2026: 100, 200, 300, 400; dez (incompleto): 900.
    { categoryId: 'food', categoryLabel: 'Alimentação', months: months({ 19: 10000, 20: 20000, 21: 30000, 22: 40000, 23: 90000 }) },
    { categoryId: 'fun', categoryLabel: 'Lazer', months: months({ 5: 50000, 22: 5000 }) },
  ],
};

describe('números das categorias', () => {
  test('a média usa os meses completos depois da primeira conta', () => {
    const series = stats.categories[0].months;
    expect(indexOf(stats, '2026-12')).toBe(23);
    expect(averageBefore(stats, series, 23)).toEqual({ cents: 25000, months: 4 });
    // Depois de dezembro, o próprio dezembro ainda não está completo.
    expect(averageBefore(stats, series, 24)).toEqual({ cents: 25000, months: 4 });
    expect(averageBefore(stats, series, 19)).toBeNull();
    expect(elapsedMonths(stats)).toBe(5);
  });

  test('ordena o ranking e inclui as categorias sem lançamentos', () => {
    const categories = [
      { id: 'fun', label: 'Lazer', color: '#c9a7ff', essential: false },
      { id: 'food', label: 'Alimentação', color: '#ff8a7e', essential: false },
      { id: 'pets', label: 'Pets', color: '#fff', essential: false },
    ];
    const month = buildRanking(stats, categories, 'MONTH', '2026-12');
    expect(month.map(row => [row.label, row.valueCents, row.baselineCents])).toEqual([
      ['Alimentação', 90000, 25000],
      ['Lazer', 0, 1250],
      ['Pets', 0, 0],
    ]);
    const year = buildRanking(stats, categories, 'YEAR', '2026-12');
    expect(year.map(row => [row.label, row.valueCents, row.baselineCents])).toEqual([
      ['Alimentação', 190000, 0],
      ['Lazer', 5000, 50000],
      ['Pets', 0, 0],
    ]);
  });

  test('descreve a variação e se ela é boa ou ruim', () => {
    expect(changeText(90000, 25000)).toBe('+3.5x');
    expect(changeText(50000, 25000)).toBe('+100%');
    expect(changeText(100000, 25000)).toBe('4x');
    expect(changeText(5000, 50000)).toBe('−90%');
    expect(changeText(100, null)).toBeNull();
    expect(changeTone('SAIDA', 90000, 25000)).toBe('bad');
    expect(changeTone('ENTRADA', 90000, 25000)).toBe('good');
    expect(changeTone('SAIDA', 10200, 10000)).toBe('neutral');
  });
});
