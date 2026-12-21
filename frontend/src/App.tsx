import { useState } from 'react';
import AppShell, { type AppPage } from './components/layout/AppShell';
import {
  SAMPLE_MONTH,
  sampleAccounts,
  sampleBalanceHistory,
  sampleCategories,
  samplePreviousMonth,
  sampleTransactions,
} from './data/sampleData';
import { formatBRL } from './lib/format';
import { accountBalances, inMonth } from './lib/summary';
import DashboardPage from './pages/DashboardPage';
import LoginPage from './pages/LoginPage';
import TransactionsPage from './pages/TransactionsPage';
import type { NewTransaction, Transaction } from './types/finance';

type AppProps = {
  /** Data de hoje (YYYY-MM-DD); injetável para testes. */
  today?: string;
};

export default function App({ today }: AppProps) {
  const [signedIn, setSignedIn] = useState(false);
  const [page, setPage] = useState<AppPage>('dashboard');
  const [transactions, setTransactions] = useState<Transaction[]>(sampleTransactions);

  if (!signedIn) {
    return <LoginPage onEnter={() => setSignedIn(true)} />;
  }

  function addTransaction(transaction: NewTransaction) {
    setTransactions(current => [...current, { ...transaction, id: crypto.randomUUID() }]);
  }

  function signOut() {
    setSignedIn(false);
    setPage('dashboard');
    setTransactions(sampleTransactions);
  }

  const totalBalance = accountBalances(sampleAccounts, inMonth(transactions, SAMPLE_MONTH))
    .reduce((sum, entry) => sum + entry.balanceCents, 0);

  return (
    <AppShell current={page} onNavigate={setPage} onSignOut={signOut} totalBalance={formatBRL(totalBalance)}>
      {page === 'dashboard' ? (
        <DashboardPage
          accounts={sampleAccounts}
          balanceHistory={sampleBalanceHistory}
          categories={sampleCategories}
          month={SAMPLE_MONTH}
          onNewTransaction={() => setPage('transactions')}
          onSeeAllTransactions={() => setPage('transactions')}
          previousMonth={samplePreviousMonth}
          transactions={transactions}
        />
      ) : (
        <TransactionsPage
          accounts={sampleAccounts}
          categories={sampleCategories}
          onAdd={addTransaction}
          today={today}
          transactions={transactions}
        />
      )}
    </AppShell>
  );
}
