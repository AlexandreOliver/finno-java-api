import { nowLocalDateTime } from '../../../shared/lib/dateTime';
import { useAsync } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import { fetchCriteria, fetchProjection } from '../api/analysisApi';
import CriteriaPanel from '../components/CriteriaPanel';
import ProjectionPanel from '../components/ProjectionPanel';
import SimulatorPanel from '../components/SimulatorPanel';

type AnalysisPageProps = {
  /** Data e hora local de agora; injetável para testes. */
  now?: string;
  timeZone: string;
};

/** Meses da projeção, a partir do atual. */
const PROJECTION_MONTHS = 12;

/**
 * Análise financeira (ADR 0028): o simulador de compra e a projeção dos próximos meses à esquerda;
 * os critérios, que os dois testam, à direita.
 */
export default function AnalysisPage({ now, timeZone }: AnalysisPageProps) {
  const { version } = useFinanceData();
  const current = now ?? nowLocalDateTime();
  const month = current.slice(0, 7);
  const criteria = useAsync(fetchCriteria, [version], 'Não foi possível carregar os critérios.');
  const projection = useAsync(
    () => fetchProjection(month, PROJECTION_MONTHS, timeZone),
    [month, timeZone, version],
    'Não foi possível carregar a projeção.',
  );

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Análise</h1>
        <p className="mt-0.5 text-xs text-finno-muted">
          Como ficam os próximos meses com o que você já lançou e planejou, e se uma compra nova cabe neles.
        </p>
      </div>
      <div className="flex flex-wrap items-start gap-3.5">
        <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-3.5">
          <SimulatorPanel timeZone={timeZone} today={current.slice(0, 10)} />
          <ProjectionPanel
            criteria={criteria.data ?? []}
            error={projection.error}
            loading={projection.loading}
            onRetry={projection.reload}
            projection={projection.data}
          />
        </div>
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-3.5 lg:max-w-[400px]">
          <CriteriaPanel criteria={criteria.data} error={criteria.error} loading={criteria.loading} onRetry={criteria.reload} />
        </div>
      </div>
    </>
  );
}
