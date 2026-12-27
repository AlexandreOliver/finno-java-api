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
  /** Texto para quando não há metas; sem ele, o bloco some. */
  emptyNote?: string;
  /** Só o essencial, como na visão geral: sem a legenda ao lado do título e sem "no mês" em cada meta. */
  compact?: boolean;
};

/**
 * Metas na visão geral (ADR 0027) e no Simulador (ADR 0038): as mensais no mês escolhido e as anuais no
 * ano dele. Sem metas, some ou mostra `emptyNote`.
 */
export default function GoalsOverview({ month, timeZone, onManage, emptyNote, compact = false }: GoalsOverviewProps) {
  const { version } = useFinanceData();
  const progress = useAsync(() => fetchGoalProgress(month, timeZone), [month, timeZone, version], 'Não foi possível carregar as metas.');

  if (progress.error) {
    return <ErrorNote message={progress.error} onRetry={progress.reload} />;
  }
  if (!progress.data || (progress.data.length === 0 && !emptyNote)) {
    return null;
  }
  return (
    <section aria-labelledby="goals-overview-title" className="panel flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-2.5">
        <h2 className="text-sm font-semibold" id="goals-overview-title">Metas</h2>
        {!compact && progress.data.length > 0 && <span className="text-xs text-finno-muted">lançado e, em cor clara, o que ainda está planejado</span>}
        {onManage && (
          <button className="ml-auto font-medium text-finno-green hover:underline" onClick={onManage} type="button">
            {progress.data.length > 0 ? 'Gerenciar' : 'Criar meta'}
          </button>
        )}
      </div>
      {progress.data.length > 0
        ? <GoalProgressList goals={progress.data} hideMonthly={compact} label="Progresso das metas" />
        : <p className="text-xs text-finno-muted">{emptyNote}</p>}
    </section>
  );
}
