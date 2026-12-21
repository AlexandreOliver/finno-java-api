import { useState } from 'react';
import { ApiError } from '../../shared/api/ApiError';
import { formatBRL } from '../../shared/lib/format';
import AccountsPage from '../accounts/pages/AccountsPage';
import { useAuth } from '../auth/context/AuthContext';
import { FinanceDataProvider, useFinanceData } from '../finance/FinanceDataContext';
import { accountBalances, inMonth } from '../finance/summary';
import OverviewPage from '../overview/pages/OverviewPage';
import TransactionsPage from '../transactions/pages/TransactionsPage';
import AppShell, { type WorkspacePage } from './AppShell';

type WorkspaceProps = {
  /** Data de hoje (YYYY-MM-DD); injetável para testes. */
  today?: string;
};

function WorkspaceContent({ today }: WorkspaceProps) {
  const { logout } = useAuth();
  const { accounts, transactions, referenceMonth } = useFinanceData();
  const [page, setPage] = useState<WorkspacePage>('overview');
  const [signOutError, setSignOutError] = useState('');

  async function handleSignOut() {
    setSignOutError('');
    try {
      await logout();
    } catch (error) {
      setSignOutError(error instanceof ApiError ? error.message : 'Não foi possível encerrar a sessão.');
    }
  }

  const totalBalance = accountBalances(accounts, inMonth(transactions, referenceMonth))
    .reduce((sum, entry) => sum + entry.balanceCents, 0);

  return (
    <AppShell
      current={page}
      onNavigate={setPage}
      onSignOut={handleSignOut}
      signOutError={signOutError}
      totalBalance={formatBRL(totalBalance)}
    >
      {page === 'overview' && (
        <OverviewPage
          onManageAccounts={() => setPage('accounts')}
          onNewTransaction={() => setPage('transactions')}
          onSeeAllTransactions={() => setPage('transactions')}
        />
      )}
      {page === 'transactions' && <TransactionsPage today={today} />}
      {page === 'accounts' && <AccountsPage />}
    </AppShell>
  );
}

export default function Workspace({ today }: WorkspaceProps) {
  return (
    <FinanceDataProvider>
      <WorkspaceContent today={today} />
    </FinanceDataProvider>
  );
}
