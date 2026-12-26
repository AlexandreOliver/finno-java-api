import { nowLocalDateTime } from '../../../shared/lib/dateTime';
import { useAsync } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import { fetchProjection, fetchStatistics } from '../api/analysisApi';
import ProjectionPanel from '../components/ProjectionPanel';
import StatisticsPanel from '../components/StatisticsPanel';

type AnalysisPageProps = {
  /** Data e hora local de agora; injetável para testes. */
  now?: string;
  timeZone: string;
  /** Abre o Planejamento, onde ficam as metas. */
  onManageGoals?: () => void;
};

/** Meses da projeção, a partir do atual. */
const PROJECTION_MONTHS = 12;

/** Análise financeira: os indicadores (ADR 0030) e a projeção dos próximos meses com as metas (ADRs 0028 e 0038). */
export default function AnalysisPage({ now, timeZone, onManageGoals }: AnalysisPageProps) {
  const { version } = useFinanceData();
  const month = (now ?? nowLocalDateTime()).slice(0, 7);
  const projection = useAsync(
    () => fetchProjection(month, PROJECTION_MONTHS, timeZone),
    [month, timeZone, version],
    'Não foi possível carregar a projeção.',
  );
  const statistics = useAsync(
    () => fetchStatistics(month, timeZone),
    [month, timeZone, version],
    'Não foi possível carregar os indicadores.',
  );

  return (
    <>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">Análise financeira</h1>
          <p className="mt-0.5 text-xs text-finno-muted">Seus números até aqui e como ficam os próximos meses com o que você já lançou e planejou.</p>
        </div>
        {onManageGoals && (
          <button className="h-9 rounded-lg px-3 text-xs font-semibold text-finno-green hover:bg-finno-raised" onClick={onManageGoals} type="button">
            Editar metas
          </button>
        )}
      </div>
      <StatisticsPanel
        error={statistics.error}
        loading={statistics.loading}
        onRetry={statistics.reload}
        statistics={statistics.data}
      />
      <ProjectionPanel
        error={projection.error}
        loading={projection.loading}
        onRetry={projection.reload}
        projection={projection.data}
      />
    </>
  );
}
