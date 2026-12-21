import { Plus } from 'lucide-react';
import { formatBRL, formatChange, formatMonthLabel, formatPercent } from '../../../shared/lib/format';
import { useFinanceData } from '../../finance/FinanceDataContext';
import { accountBalances, expensesByCategory, inMonth, sortByDateDesc, totals } from '../../finance/summary';
import TransactionsTable from '../../transactions/components/TransactionsTable';
import AccountsPanel from '../components/AccountsPanel';
import BalanceChart from '../components/BalanceChart';
import CategoryBreakdown from '../components/CategoryBreakdown';
import KpiCard from '../components/KpiCard';

type OverviewPageProps = {
  onNewTransaction: () => void;
  onSeeAllTransactions: () => void;
  onManageAccounts: () => void;
};

export default function OverviewPage({ onNewTransaction, onSeeAllTransactions, onManageAccounts }: OverviewPageProps) {
  const {
    referenceMonth: month,
    transactions,
    accounts,
    categories,
    balanceHistory,
    previousMonth,
  } = useFinanceData();
  const monthTransactions = inMonth(transactions, month);
  const current = totals(monthTransactions);
  const balances = accountBalances(accounts, monthTransactions);
  const totalBalance = balances.reduce((sum, entry) => sum + entry.balanceCents, 0);
  const previousBalance = balanceHistory[balanceHistory.length - 1]?.balanceCents ?? 0;
  const previousResult = previousMonth.revenueCents - previousMonth.expenseCents;
  const chartPoints = [...balanceHistory, { month, balanceCents: totalBalance }];
  const versus = (change: string | null) => (change ? `${change} vs mês anterior` : null);
  const tone = (good: boolean) => (good ? 'good' : 'bad');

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

      <section aria-label="Indicadores do mês" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,170px),1fr))] gap-2.5">
        <KpiCard
          label="Saldo total"
          note={versus(formatChange(totalBalance, previousBalance))}
          noteTone={tone(totalBalance >= previousBalance)}
          value={formatBRL(totalBalance)}
        />
        <KpiCard
          label="Receitas"
          note={versus(formatChange(current.revenueCents, previousMonth.revenueCents))}
          noteTone={tone(current.revenueCents >= previousMonth.revenueCents)}
          tone="positive"
          value={formatBRL(current.revenueCents)}
        />
        <KpiCard
          label="Despesas"
          note={versus(formatChange(current.expenseCents, previousMonth.expenseCents))}
          noteTone={tone(current.expenseCents <= previousMonth.expenseCents)}
          tone="negative"
          value={formatBRL(current.expenseCents)}
        />
        <KpiCard
          label="Resultado"
          note={versus(formatChange(current.resultCents, previousResult))}
          noteTone={tone(current.resultCents >= previousResult)}
          value={formatBRL(current.resultCents)}
        />
        <KpiCard
          label="Taxa de poupança"
          note="Parte das receitas que sobrou"
          tone="highlight"
          value={formatPercent(current.savingsRate)}
        />
      </section>

      <div className="flex flex-wrap gap-3.5">
        <BalanceChart points={chartPoints} />
        <CategoryBreakdown entries={expensesByCategory(categories, monthTransactions)} totalCents={current.expenseCents} />
      </div>

      <div className="flex flex-wrap gap-3.5">
        <AccountsPanel balances={balances} onManage={onManageAccounts} />
        <section className="panel flex-[2_1_520px]">
          <div className="mb-3 flex justify-between gap-2">
            <h2 className="text-sm font-semibold">Últimas transações</h2>
            <button className="font-medium text-finno-green hover:underline" onClick={onSeeAllTransactions} type="button">
              Ver todas
            </button>
          </div>
          <TransactionsTable
            accounts={accounts}
            caption="Últimas cinco transações"
            categories={categories}
            transactions={sortByDateDesc(transactions).slice(0, 5)}
          />
        </section>
      </div>
    </>
  );
}
