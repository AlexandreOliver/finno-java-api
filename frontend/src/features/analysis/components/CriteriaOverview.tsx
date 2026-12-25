import { ErrorNote } from '../../../shared/components/Status';
import { useAsync } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import { fetchProjection } from '../api/analysisApi';
import CheckList from './CheckList';
import { MonthStatus } from './ProjectionPanel';

type CriteriaOverviewProps = {
  /** Mês escolhido na visão geral, como "2026-12". */
  month: string;
  timeZone: string;
  onOpenAnalysis?: () => void;
};

/**
 * Saúde do mês na visão geral (ADR 0028): os critérios avaliados no mês escolhido, com o lançado e
 * os planejados pendentes. Some quando não há critérios.
 */
export default function CriteriaOverview({ month, timeZone, onOpenAnalysis }: CriteriaOverviewProps) {
  const { version } = useFinanceData();
  const projection = useAsync(() => fetchProjection(month, 1, timeZone), [month, timeZone, version], 'Não foi possível avaliar os critérios.');

  if (projection.error) {
    return <ErrorNote message={projection.error} onRetry={projection.reload} />;
  }
  const current = projection.data?.months[0];
  if (!current || current.checks.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="criteria-overview-title" className="panel flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <h2 className="text-sm font-semibold" id="criteria-overview-title">Critérios do mês</h2>
        <MonthStatus month={current} />
        {onOpenAnalysis && (
          <button className="ml-auto h-8 rounded-md px-2 text-xs font-semibold text-finno-green hover:bg-finno-raised" onClick={onOpenAnalysis} type="button">
            Ver análise
          </button>
        )}
      </div>
      <CheckList checks={current.checks} criteria={[]} />
    </section>
  );
}
