import { useState } from 'react';
import { ErrorNote, LoadingNote } from '../../shared/components/Status';
import { ApiError } from '../../shared/api/ApiError';
import { browserTimeZone, nowLocalDateTime } from '../../shared/lib/dateTime';
import { formatBRL } from '../../shared/lib/format';
import { useAsync } from '../../shared/lib/useAsync';
import AnalysisPage from '../analysis/pages/AnalysisPage';
import SimulatorPage from '../analysis/pages/SimulatorPage';
import AccountsPage, { type TransactionsFilters } from '../accounts/pages/AccountsPage';
import CalendarPage from '../calendar/pages/CalendarPage';
import CategoriesPage from '../categories/pages/CategoriesPage';
import { fetchCurrentUser } from '../auth/api/userApi';
import { useAuth } from '../auth/context/AuthContext';
import { FinanceDataProvider, useFinanceData } from '../finance/FinanceDataContext';
import OverviewPage from '../overview/pages/OverviewPage';
import PlanningPage from '../planning/pages/PlanningPage';
import TransactionsPage from '../transactions/pages/TransactionsPage';
import AppShell, { type WorkspacePage } from './AppShell';

type WorkspaceProps = {
  /** Data e hora local de agora ("YYYY-MM-DDTHH:mm"); injetável para testes. */
  now?: string;
  /** Fuso IANA de quem usa; por padrão, o do navegador. */
  timeZone?: string;
};

function WorkspaceContent({ now, timeZone }: { now?: string; timeZone: string }) {
  const { logout } = useAuth();
  const { status, loadError, reload, accounts } = useFinanceData();
  const user = useAsync(fetchCurrentUser, []);
  const [page, setPage] = useState<WorkspacePage>('overview');
  /** Filtros com que a tela de transações abre quando vem da visão geral ou de Contas. */
  const [transactionsFilters, setTransactionsFilters] = useState<TransactionsFilters | undefined>();
  const [signOutError, setSignOutError] = useState('');
  // Sem `now` injetado, cada tela calcula o próprio "agora" ao abrir.
  const month = (now ?? nowLocalDateTime()).slice(0, 7);

  async function handleSignOut() {
    setSignOutError('');
    try {
      await logout();
    } catch (error) {
      setSignOutError(error instanceof ApiError ? error.message : 'Não foi possível encerrar a sessão.');
    }
  }

  const totalBalance = accounts.reduce((sum, account) => sum + account.balanceCents, 0);

  return (
    <AppShell
      current={page}
      onNavigate={next => {
        setTransactionsFilters(undefined);
        setPage(next);
      }}
      onSignOut={handleSignOut}
      signOutError={signOutError}
      totalBalance={status === 'ready' ? formatBRL(totalBalance) : '—'}
      userName={user.data?.name}
    >
      {status === 'loading' && <LoadingNote>Carregando seus dados...</LoadingNote>}
      {status === 'error' && <ErrorNote message={loadError} onRetry={reload} />}
      {status === 'ready' && (
        <>
          {page === 'overview' && (
            <OverviewPage
              month={month}
              now={now}
              onManageAccounts={() => setPage('accounts')}
              onOpenPlanning={() => setPage('planning')}
              onOpenAnalysis={() => setPage('analysis')}
              onNewTransaction={() => {
                setTransactionsFilters(undefined);
                setPage('transactions');
              }}
              onSeeAllTransactions={selected => {
                setTransactionsFilters({ month: selected });
                setPage('transactions');
              }}
              timeZone={timeZone}
            />
          )}
          {page === 'transactions' && (
            <TransactionsPage
              initialFilters={transactionsFilters}
              now={now}
              onManageCategories={() => setPage('categories')}
              timeZone={timeZone}
            />
          )}
          {page === 'accounts' && (
            <AccountsPage
              now={now}
              onSeeTransactions={filters => {
                setTransactionsFilters(filters);
                setPage('transactions');
              }}
              timeZone={timeZone}
            />
          )}
          {page === 'calendar' && <CalendarPage now={now} onOpenPlanning={() => setPage('planning')} timeZone={timeZone} />}
          {page === 'planning' && <PlanningPage now={now} timeZone={timeZone} />}
          {page === 'simulator' && <SimulatorPage now={now} timeZone={timeZone} />}
          {page === 'analysis' && <AnalysisPage now={now} onManageCriteria={() => setPage('simulator')} timeZone={timeZone} />}
          {page === 'categories' && (
            <CategoriesPage
              now={now}
              onSeeTransactions={filters => {
                setTransactionsFilters(filters);
                setPage('transactions');
              }}
              timeZone={timeZone}
            />
          )}
        </>
      )}
    </AppShell>
  );
}

export default function Workspace({ now, timeZone = browserTimeZone() }: WorkspaceProps) {
  return (
    <FinanceDataProvider>
      <WorkspaceContent now={now} timeZone={timeZone} />
    </FinanceDataProvider>
  );
}
