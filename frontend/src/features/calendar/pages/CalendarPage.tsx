import { useState } from 'react';
import MonthNavigator from '../../../shared/components/MonthNavigator';
import { ErrorNote, LoadingNote } from '../../../shared/components/Status';
import { nowLocalDateTime } from '../../../shared/lib/dateTime';
import { formatBRL, formatPercent } from '../../../shared/lib/format';
import { useAsync } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import KpiCard from '../../overview/components/KpiCard';
import { fetchDailyBudget } from '../api/dailyBudgetApi';
import DayPanel from '../components/DayPanel';
import LimitBreakdown from '../components/LimitBreakdown';
import MonthGrid from '../components/MonthGrid';
import type { DailyBudget } from '../model/dailyBudget';

type CalendarPageProps = {
  /** Data e hora local de agora; injetável para testes. */
  now?: string;
  timeZone: string;
  onOpenPlanning: () => void;
};

function Indicators({ budget }: { budget: DailyBudget }) {
  const today = budget.days.find(day => day.date === budget.today);
  const left = today ? today.limitCents - today.spentCents : 0;
  const projected = budget.projectedSavingsCents;
  const share = projected !== null && budget.incomeCents > 0 ? `${formatPercent(projected / budget.incomeCents)} da receita` : null;
  const target = budget.hasSavingsGoal ? `meta de ${formatBRL(budget.savingsCents)}` : 'sem meta de Poupança';
  const finished = budget.days[budget.days.length - 1].date < budget.today;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <KpiCard
        label="Receita média por dia"
        note={`${formatBRL(budget.incomeCents)} ÷ ${budget.days.length} dias`}
        tone="positive"
        value={formatBRL(budget.averageIncomeCents)}
      />
      <KpiCard
        label="Gasto médio por dia"
        note={budget.averageSpentCents === null ? 'o mês ainda não começou' : 'sem as contas separadas'}
        value={budget.averageSpentCents === null ? '—' : formatBRL(budget.averageSpentCents)}
      />
      {today ? (
        <KpiCard
          label="Limite de hoje"
          note={left < 0 ? `passou ${formatBRL(-left)}` : `ainda restam ${formatBRL(left)}`}
          noteTone={left < 0 ? 'bad' : 'neutral'}
          tone="highlight"
          value={formatBRL(today.limitCents)}
        />
      ) : (
        <KpiCard label="Limite inicial por dia" note="antes dos ajustes" tone="highlight" value={formatBRL(budget.baseLimitCents)} />
      )}
      <KpiCard
        label={finished ? 'Economia do mês' : 'Economia no ritmo atual'}
        note={[share, target].filter(Boolean).join(', ')}
        tone={projected === null ? 'neutral' : projected < 0 ? 'negative' : projected < budget.savingsCents ? 'highlight' : 'positive'}
        value={projected === null ? '—' : formatBRL(projected)}
      />
    </div>
  );
}

/**
 * Calendário de limite diário (ADR 0036): quanto se recebe e se gasta por dia, e quanto dá para
 * gastar em cada dia sem perder a economia do mês.
 */
export default function CalendarPage({ now, timeZone, onOpenPlanning }: CalendarPageProps) {
  const { version } = useFinanceData();
  const [month, setMonth] = useState((now ?? nowLocalDateTime()).slice(0, 7));
  const [selected, setSelected] = useState<string | null>(null);
  const { data, error, loading, reload } = useAsync(
    () => fetchDailyBudget(month, timeZone),
    [month, timeZone, version],
    'Não foi possível carregar o calendário.',
  );
  // Ao trocar de mês, os números do anterior não ficam sob o nome do novo.
  const budget = data?.month === month ? data : null;
  const selectedDate = budget && (budget.days.find(day => day.date === selected) ?? budget.days.find(day => day.date === budget.today) ?? budget.days[0]).date;

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <h1 className="text-[22px] font-semibold">Calendário</h1>
        <div aria-label="Mês do calendário" className="-mr-2 ml-auto flex items-center" role="group">
          <MonthNavigator month={month} onChange={setMonth} />
        </div>
      </div>
      {error && <ErrorNote message={error} onRetry={reload} />}
      {!budget && loading && <LoadingNote>Carregando o calendário...</LoadingNote>}
      {budget && selectedDate && (
        <>
          <Indicators budget={budget} />
          <div className="flex flex-wrap items-stretch gap-3.5">
            <MonthGrid budget={budget} onSelect={setSelected} selectedDate={selectedDate} />
            <DayPanel budget={budget} selectedDate={selectedDate} />
          </div>
          <LimitBreakdown budget={budget} onOpenPlanning={onOpenPlanning} />
        </>
      )}
    </>
  );
}
