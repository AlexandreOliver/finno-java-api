import { Plus } from 'lucide-react';
import { ErrorNote, LoadingNote } from '../../../shared/components/Status';
import { formatBRL, formatChange, formatMonthLabel, formatPercent } from '../../../shared/lib/format';
import { useAsync } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import { previousMonthOf, savingsRate } from '../../finance/summary';
import { fetchTransactions } from '../../transactions/api/transactionsApi';
import TransactionsTable from '../../transactions/components/TransactionsTable';
import { fetchBalanceHistory, fetchMonthlySummary } from '../api/summaryApi';
import AccountsPanel from '../components/AccountsPanel';
import BalanceChart from '../components/BalanceChart';
import CategoryBreakdown from '../components/CategoryBreakdown';
import KpiCard from '../components/KpiCard';

type OverviewPageProps = {
  /** Mês exibido, como "2026-12". */
  month: string;
  /** Fuso IANA de quem consulta, para o histórico de saldo. */
  timeZone: string;
  onNewTransaction: () => void;
  onSeeAllTransactions: () => void;
  onManageAccounts: () => void;
};

const FALLBACK_COLOR = '#8a9c94';

/** Os números vêm dos resumos da API (ADR 0013); a tela só formata e compara. */
export default function OverviewPage({ month, timeZone, onNewTransaction, onSeeAllTransactions, onManageAccounts }: OverviewPageProps) {
  const { accounts, categories, version } = useFinanceData();
  const year = Number(month.slice(0, 4));
  const summary = useAsync(() => fetchMonthlySummary(month), [month, version], 'Não foi possível carregar o resumo do mês.');
  const history = useAsync(() => fetchBalanceHistory(year, timeZone), [year, timeZone, version], 'Não foi possível carregar o histórico de saldo.');
  const recent = useAsync(() => fetchTransactions({ size: 5 }), [version], 'Não foi possível carregar as últimas transações.');

  const totalBalance = accounts.reduce((sum, account) => sum + account.balanceCents, 0);
  const previousMonth = previousMonthOf(month);
  const previousBalance = history.data?.points.find(point => point.month === previousMonth)?.balanceCents;
  const versus = (change: string | null) => (change ? `${change} vs mês anterior` : null);
  const tone = (good: boolean) => (good ? 'good' : 'bad');
  const colorById = new Map(categories.map(category => [category.id, category.color]));

  const current = summary.data?.month;
  const previous = summary.data?.previousMonth;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        <h1 className="flex-[1_1_220px] text-[22px] font-semibold">{formatMonthLabel(month)}</h1>
        <button
          className="flex h-11 items-center gap-1.5 rounded-lg bg-finno-green px-4 font-bold text-finno-green-ink hover:brightness-110"
          onClick={onNewTransaction}
          type="button"
        >
          <Plus aria-hidden="true" size={16} strokeWidth={2.5} />
          Nova transação
        </button>
      </div>

      {summary.error && <ErrorNote message={summary.error} onRetry={summary.reload} />}
      {!summary.data && summary.loading && <LoadingNote>Carregando o resumo do mês...</LoadingNote>}

      {current && previous && (
        <section aria-label="Indicadores do mês" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,170px),1fr))] gap-2.5">
          <KpiCard
            label="Saldo total"
            note={previousBalance === undefined ? null : versus(formatChange(totalBalance, previousBalance))}
            noteTone={tone(previousBalance === undefined || totalBalance >= previousBalance)}
            value={formatBRL(totalBalance)}
          />
          <KpiCard
            label="Receitas"
            note={versus(formatChange(current.revenueCents, previous.revenueCents))}
            noteTone={tone(current.revenueCents >= previous.revenueCents)}
            tone="positive"
            value={formatBRL(current.revenueCents)}
          />
          <KpiCard
            label="Despesas"
            note={versus(formatChange(current.expenseCents, previous.expenseCents))}
            noteTone={tone(current.expenseCents <= previous.expenseCents)}
            tone="negative"
            value={formatBRL(current.expenseCents)}
          />
          <KpiCard
            label="Resultado"
            note={versus(formatChange(current.resultCents, previous.resultCents))}
            noteTone={tone(current.resultCents >= previous.resultCents)}
            value={formatBRL(current.resultCents)}
          />
          <KpiCard
            label="Taxa de poupança"
            note="Parte das receitas que sobrou"
            tone="highlight"
            value={formatPercent(savingsRate(current.revenueCents, current.resultCents))}
          />
        </section>
      )}

      <div className="flex flex-wrap gap-3.5">
        {history.error ? (
          <div className="flex-[2_1_520px]"><ErrorNote message={history.error} onRetry={history.reload} /></div>
        ) : (
          history.data && <BalanceChart points={history.data.points} />
        )}
        {summary.data && current && (
          <CategoryBreakdown
            entries={summary.data.expensesByCategory.map(entry => ({
              category: {
                id: entry.categoryId,
                label: entry.categoryLabel,
                color: colorById.get(entry.categoryId) ?? FALLBACK_COLOR,
              },
              totalCents: entry.amountCents,
            }))}
            totalCents={current.expenseCents}
          />
        )}
      </div>

      <div className="flex flex-wrap gap-3.5">
        {summary.data && <AccountsPanel accounts={summary.data.accounts} onManage={onManageAccounts} />}
        <section className="panel min-w-0 flex-[2_1_520px]">
          <div className="mb-3 flex justify-between gap-2">
            <h2 className="text-sm font-semibold">Últimas transações</h2>
            <button className="font-medium text-finno-green hover:underline" onClick={onSeeAllTransactions} type="button">
              Ver todas
            </button>
          </div>
          {recent.error && <ErrorNote message={recent.error} onRetry={recent.reload} />}
          {!recent.data && recent.loading && <LoadingNote>Carregando transações...</LoadingNote>}
          {recent.data && (
            <TransactionsTable
              caption="Últimas cinco transações"
              categories={categories}
              emptyMessage="Nenhuma transação registrada."
              transactions={recent.data.items}
            />
          )}
        </section>
      </div>
    </>
  );
}
