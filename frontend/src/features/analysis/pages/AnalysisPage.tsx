import { nowLocalDateTime } from '../../../shared/lib/dateTime';
import { useAsync } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import { fetchCriteria, fetchProjection, fetchStatistics } from '../api/analysisApi';
import ProjectionPanel from '../components/ProjectionPanel';
import StatisticsPanel from '../components/StatisticsPanel';

type AnalysisPageProps = {
  /** Data e hora local de agora; injetável para testes. */
  now?: string;
  timeZone: string;
  /** Abre o Simulador, onde ficam os critérios. */
  onManageCriteria?: () => void;
};

/** Meses da projeção, a partir do atual. */
const PROJECTION_MONTHS = 12;

/** Análise financeira: os indicadores (ADR 0030) e a projeção dos próximos meses com os critérios (ADR 0028). */
export default function AnalysisPage({ now, timeZone, onManageCriteria }: AnalysisPageProps) {
  const { version } = useFinanceData();
  const month = (now ?? nowLocalDateTime()).slice(0, 7);
  // Só para o nome do cartão no teto da fatura.
  const criteria = useAsync(fetchCriteria, [version], 'Não foi possível carregar os critérios.');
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
        {onManageCriteria && (
          <button className="h-9 rounded-lg px-3 text-xs font-semibold text-finno-green hover:bg-finno-raised" onClick={onManageCriteria} type="button">
            Editar critérios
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
        criteria={criteria.data ?? []}
        error={projection.error}
        loading={projection.loading}
        onRetry={projection.reload}
        projection={projection.data}
      />
    </>
  );
}
