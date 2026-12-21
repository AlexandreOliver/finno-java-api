import type { Account, Category, Transaction } from '../types/finance';

export function signedAmount(transaction: Transaction): number {
  return transaction.type === 'ENTRADA' ? transaction.amountCents : -transaction.amountCents;
}

export function inMonth(transactions: Transaction[], yearMonth: string): Transaction[] {
  return transactions.filter(transaction => transaction.paidAt.startsWith(yearMonth));
}

export function totals(transactions: Transaction[]) {
  let revenueCents = 0;
  let expenseCents = 0;
  for (const transaction of transactions) {
    if (transaction.type === 'ENTRADA') {
      revenueCents += transaction.amountCents;
    } else {
      expenseCents += transaction.amountCents;
    }
  }
  const resultCents = revenueCents - expenseCents;
  return {
    revenueCents,
    expenseCents,
    resultCents,
    savingsRate: revenueCents > 0 ? resultCents / revenueCents : 0,
  };
}

/** Saldo atual de cada conta: saldo de abertura mais as movimentações dela. */
export function accountBalances(accounts: Account[], transactions: Transaction[]) {
  return accounts.map(account => {
    const changeCents = transactions
      .filter(transaction => transaction.accountId === account.id)
      .reduce((sum, transaction) => sum + signedAmount(transaction), 0);
    return { account, changeCents, balanceCents: account.openingBalanceCents + changeCents };
  });
}

/** Despesas por categoria, da maior para a menor, sem categorias zeradas. */
export function expensesByCategory(categories: Category[], transactions: Transaction[]) {
  return categories
    .map(category => ({
      category,
      totalCents: transactions
        .filter(transaction => transaction.type === 'SAIDA' && transaction.categoryId === category.id)
        .reduce((sum, transaction) => sum + transaction.amountCents, 0),
    }))
    .filter(entry => entry.totalCents > 0)
    .sort((a, b) => b.totalCents - a.totalCents);
}

/** Mais recentes primeiro; empates mantêm a ordem de inserção mais nova antes. */
export function sortByDateDesc(transactions: Transaction[]): Transaction[] {
  return transactions
    .map((transaction, index) => ({ transaction, index }))
    .sort((a, b) => b.transaction.paidAt.localeCompare(a.transaction.paidAt) || b.index - a.index)
    .map(entry => entry.transaction);
}
