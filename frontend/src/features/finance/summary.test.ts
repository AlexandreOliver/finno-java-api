import { describe, expect, it } from 'vitest';
import type { Account, Category, Transaction } from './model';
import { accountBalances, expensesByCategory, inMonth, sortByDateDesc, totals } from './summary';

const tx = (overrides: Partial<Transaction>): Transaction => ({
  id: Math.random().toString(36),
  description: 'Teste',
  type: 'SAIDA',
  categoryId: 'a',
  accountId: 'x',
  amountCents: 1000,
  paidAt: '2026-12-10',
  ...overrides,
});

const transactions = [
  tx({ type: 'ENTRADA', amountCents: 50000, categoryId: 'renda' }),
  tx({ amountCents: 12000, categoryId: 'a' }),
  tx({ amountCents: 3000, categoryId: 'b', accountId: 'y' }),
  tx({ amountCents: 9999, paidAt: '2026-11-30' }),
];

describe('totals', () => {
  it('sums revenues and expenses of the month', () => {
    expect(totals(inMonth(transactions, '2026-12'))).toEqual({
      revenueCents: 50000,
      expenseCents: 15000,
      resultCents: 35000,
      savingsRate: 0.7,
    });
  });

  it('has no savings rate without revenue', () => {
    expect(totals([tx({})]).savingsRate).toBe(0);
  });
});

describe('accountBalances', () => {
  it('applies each account movement to its opening balance', () => {
    const accounts: Account[] = [
      { id: 'x', label: 'X', kind: 'CHECKING', institutionName: null, openingBalanceCents: 1000 },
      { id: 'y', label: 'Y', kind: 'SAVINGS', institutionName: null, openingBalanceCents: 5000 },
    ];
    const balances = accountBalances(accounts, inMonth(transactions, '2026-12'));
    expect(balances.map(entry => entry.balanceCents)).toEqual([39000, 2000]);
    expect(balances.map(entry => entry.changeCents)).toEqual([38000, -3000]);
  });
});

describe('expensesByCategory', () => {
  it('ranks expense categories and drops empty ones', () => {
    const categories: Category[] = [
      { id: 'b', label: 'B', appliesTo: 'SAIDA', color: '#000' },
      { id: 'a', label: 'A', appliesTo: 'SAIDA', color: '#000' },
      { id: 'c', label: 'C', appliesTo: 'SAIDA', color: '#000' },
      { id: 'renda', label: 'Renda', appliesTo: 'ENTRADA', color: '#000' },
    ];
    const result = expensesByCategory(categories, inMonth(transactions, '2026-12'));
    expect(result.map(entry => [entry.category.id, entry.totalCents])).toEqual([
      ['a', 12000],
      ['b', 3000],
    ]);
  });
});

describe('sortByDateDesc', () => {
  it('puts newest first and newer insertions first on the same day', () => {
    const list = [
      tx({ id: '1', paidAt: '2026-12-01' }),
      tx({ id: '2', paidAt: '2026-12-05' }),
      tx({ id: '3', paidAt: '2026-12-05' }),
    ];
    expect(sortByDateDesc(list).map(item => item.id)).toEqual(['3', '2', '1']);
  });
});
