import { useState } from 'react';
import { Plus, Undo2 } from 'lucide-react';
import MonthNavigator from '../../../shared/components/MonthNavigator';
import { ErrorNote, LoadingNote } from '../../../shared/components/Status';
import { formatBRL, formatChange, formatMonthLabel, formatPercent } from '../../../shared/lib/format';
import { useAsync } from '../../../shared/lib/useAsync';
import { isOutsideAvailable, splitBalance, type BalanceParts } from '../../accounts/model/account';
import { useFinanceData } from '../../finance/FinanceDataContext';
import { monthRange, previousMonthOf, savingsRate } from '../../finance/summary';
import { fetchMovements } from '../../movements/api/movementsApi';
import MovementsTable from '../../movements/components/MovementsTable';
import { fetchBalanceHistory, fetchMonthlySummary } from '../api/summaryApi';
import AccountsPanel from '../components/AccountsPanel';
import BalanceChart from '../components/BalanceChart';
import CategoryBreakdown from '../components/CategoryBreakdown';
import KpiCard from '../components/KpiCard';
import CriteriaOverview from '../../analysis/components/CriteriaOverview';
import GoalsOverview from '../../goals/components/GoalsOverview';
import PendingPlanned from '../../planning/components/PendingPlanned';

type OverviewPageProps = {
  /** Mês corrente, como "2026-12": a tela abre nele e não passa dele. */
  month: string;
  /** Fuso IANA de quem consulta, para o histórico de saldo. */
  timeZone: string;
  onNewTransaction: () => void;
  /** Abre a tela de transações no mês indicado. */
  onSeeAllTransactions: (month: string) => void;
  onManageAccounts: () => void;
  /** Abre a tela de Planejamento. */
  onOpenPlanning?: () => void;
  /** Abre a tela de Análise, a partir dos critérios do mês. */
  onOpenAnalysis?: () => void;
  /** Data e hora local de agora; injetável para testes. */
  now?: string;
};

const FALLBACK_COLOR = '#8a9c94';

/**
 * Os números vêm dos resumos da API (ADR 0013); a tela só formata e compara. Abre no mês
 * corrente, e as setas trocam o mês de todos os blocos; o gráfico mostra o ano do mês
 * escolhido.
 */
export default function OverviewPage({
  month: currentMonth, timeZone, onNewTransaction, onSeeAllTransactions, onManageAccounts, onOpenPlanning, onOpenAnalysis, now,
}: OverviewPageProps) {
  const { accounts, categories, version } = useFinanceData();
  const [month, setMonth] = useState(currentMonth);
  const isCurrent = month === currentMonth;
  const year = Number(month.slice(0, 4));
  const previousMonth = previousMonthOf(month);
  const previousYear = Number(previousMonth.slice(0, 4));
  const summary = useAsync(() => fetchMonthlySummary(month), [month, version], 'Não foi possível carregar o resumo do mês.');
  const history = useAsync(() => fetchBalanceHistory(year, timeZone), [year, timeZone, version], 'Não foi possível carregar o histórico de saldo.');
  // Em janeiro, o saldo do mês anterior está no histórico do ano anterior.
  const previousHistory = useAsync(
    () => (previousYear === year ? Promise.resolve(null) : fetchBalanceHistory(previousYear, timeZone)),
    [previousYear, year, timeZone, version],
  );
  const recent = useAsync(
    () => fetchMovements({ ...monthRange(month), size: 5 }),
    [month, version],
    'Não foi possível carregar os últimos lançamentos.',
  );

  const balanceAt = (target: string) =>
    [...(history.data?.points ?? []), ...(previousHistory.data?.points ?? [])].find(point => point.month === target);
  // No mês corrente, o saldo de agora vem das contas; nos anteriores, o do fim do mês.
  const today = splitBalance(accounts);
  const past = balanceAt(month);
  const balance: BalanceParts | undefined = isCurrent ? today : past && { ...past, totalCents: past.balanceCents };
  const previousBalance = balanceAt(previousMonth);
  // Sem reserva nem investimentos à parte, o disponível é o patrimônio inteiro: basta um número.
  const divided = accounts.some(isOutsideAvailable);
  const monthName = formatMonthLabel(month).split(' ')[0].toLowerCase();
  const versus = (change: string | null) => (change ? `${change} vs mês anterior` : null);
  const tone = (good: boolean) => (good ? 'good' : 'bad');
  const colorById = new Map(categories.map(category => [category.id, category.color]));

  const current = summary.data?.month;
  const previous = summary.data?.previousMonth;

  const availableCard = (
    <KpiCard
      label={isCurrent ? 'Saldo disponível' : 'Disponível no fim do mês'}
      note={balance && previousBalance ? versus(formatChange(balance.availableCents, previousBalance.availableCents)) : null}
      // Guardar também diminui o disponível: a queda não é boa nem ruim.
      noteTone={divided ? 'neutral' : tone(!balance || !previousBalance || balance.availableCents >= previousBalance.availableCents)}
      tone={divided ? 'positive' : 'neutral'}
      value={balance ? formatBRL(balance.availableCents) : '—'}
    />
  );

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        {/* No celular, o mês fica centralizado e "Voltar ao mês atual" vira um ícone na mesma linha, junto à borda direita. */}
        <div className="relative flex min-w-0 flex-[1_1_220px] items-center justify-center gap-1 sm:justify-start">
          <h1 className="sr-only">Visão geral de {formatMonthLabel(month)}</h1>
          <MonthNavigator labelClassName="min-w-0 truncate text-lg font-semibold sm:text-[22px]" max={currentMonth} month={month} onChange={setMonth} />
          {!isCurrent && (
            <button
              aria-label="Voltar ao mês atual"
              className="absolute right-0 grid h-9 shrink-0 place-items-center rounded-md px-2 text-[13px] text-finno-muted hover:bg-finno-raised hover:text-finno-ink sm:static sm:ml-1 sm:px-2.5"
              onClick={() => setMonth(currentMonth)}
              title="Voltar ao mês atual"
              type="button"
            >
              <Undo2 aria-hidden="true" className="sm:hidden" size={17} />
              <span aria-hidden="true" className="hidden whitespace-nowrap sm:inline">Voltar ao mês atual</span>
            </button>
          )}
        </div>
        <button
          className="flex h-11 items-center justify-center gap-1.5 rounded-lg bg-finno-green px-4 font-bold text-finno-green-ink hover:brightness-110 max-sm:w-full"
          onClick={onNewTransaction}
          type="button"
        >
          <Plus aria-hidden="true" size={16} strokeWidth={2.5} />
          Nova transação
        </button>
      </div>

      {summary.error && <ErrorNote message={summary.error} onRetry={summary.reload} />}
      {!summary.data && summary.loading && <LoadingNote>Carregando o resumo do mês...</LoadingNote>}

      {divided && (
        <section aria-label="Seu dinheiro" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,150px),1fr))] gap-2.5">
          {availableCard}
          <KpiCard label="Reserva de emergência" note="Fora do disponível" value={balance ? formatBRL(balance.reserveCents) : '—'} />
          <KpiCard label="Investido" note="Fora do disponível" value={balance ? formatBRL(balance.investedCents) : '—'} />
          <KpiCard
            label="Patrimônio"
            note={balance && previousBalance ? versus(formatChange(balance.totalCents, previousBalance.balanceCents)) : null}
            noteTone={tone(!balance || !previousBalance || balance.totalCents >= previousBalance.balanceCents)}
            value={balance ? formatBRL(balance.totalCents) : '—'}
          />
        </section>
      )}

      {current && previous && (
        <section aria-label="Indicadores do mês" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,170px),1fr))] gap-2.5">
          {!divided && availableCard}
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

      {isCurrent && <PendingPlanned month={currentMonth} now={now} onOpenPlanning={onOpenPlanning} timeZone={timeZone} />}

      <GoalsOverview month={month} onManage={onOpenPlanning} timeZone={timeZone} />
      <CriteriaOverview month={month} onOpenAnalysis={onOpenAnalysis} timeZone={timeZone} />

      <div className="flex flex-wrap gap-3.5">
        {history.error ? (
          <div className="flex-[2_1_520px]"><ErrorNote message={history.error} onRetry={history.reload} /></div>
        ) : (
          history.data && <BalanceChart currentMonth={currentMonth} divided={divided} points={history.data.points} selectedMonth={month} />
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
        {summary.data && (
          <AccountsPanel accounts={summary.data.accounts} monthName={isCurrent ? undefined : monthName} onManage={onManageAccounts} />
        )}
        <section className="panel min-w-0 flex-[2_1_520px]">
          <div className="mb-3 flex justify-between gap-2">
            <h2 className="text-sm font-semibold">{isCurrent ? 'Últimos lançamentos' : `Últimos lançamentos de ${monthName}`}</h2>
            <button className="font-medium text-finno-green hover:underline" onClick={() => onSeeAllTransactions(month)} type="button">
              Ver todas
            </button>
          </div>
          {recent.error && <ErrorNote message={recent.error} onRetry={recent.reload} />}
          {!recent.data && recent.loading && <LoadingNote>Carregando lançamentos...</LoadingNote>}
          {recent.data && (
            <MovementsTable
              caption="Últimos cinco lançamentos"
              categories={categories}
              emptyMessage={`Nenhum lançamento em ${monthName}.`}
              movements={recent.data.items}
            />
          )}
        </section>
      </div>
    </>
  );
}
