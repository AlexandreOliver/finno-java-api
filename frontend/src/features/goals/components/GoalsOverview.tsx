import { ErrorNote } from '../../../shared/components/Status';
import { useAsync } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import { fetchGoalProgress } from '../api/goalsApi';
import GoalProgressList from './GoalProgressList';

type GoalsOverviewProps = {
  /** Mês escolhido na visão geral, como "2026-12". */
  month: string;
  timeZone: string;
  onManage?: () => void;
};

/**
 * Metas na visão geral (ADR 0027): as mensais no mês escolhido e as anuais no ano dele. Some
 * quando não há metas.
 */
export default function GoalsOverview({ month, timeZone, onManage }: GoalsOverviewProps) {
  const { version } = useFinanceData();
  const progress = useAsync(() => fetchGoalProgress(month, timeZone), [month, timeZone, version], 'Não foi possível carregar as metas.');

  if (progress.error) {
    return <ErrorNote message={progress.error} onRetry={progress.reload} />;
  }
  if (!progress.data || progress.data.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="goals-overview-title" className="panel flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-2.5">
        <h2 className="text-sm font-semibold" id="goals-overview-title">Metas</h2>
        <span className="text-xs text-finno-muted">lançado e, em cor clara, o que ainda está planejado</span>
        {onManage && (
          <button className="ml-auto font-medium text-finno-green hover:underline" onClick={onManage} type="button">
            Gerenciar
          </button>
        )}
      </div>
      <GoalProgressList goals={progress.data} label="Progresso das metas" />
    </section>
  );
}
