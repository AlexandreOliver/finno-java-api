import { nowLocalDateTime } from '../../../shared/lib/dateTime';
import { useAsync } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import { fetchStatistics } from '../api/analysisApi';
import StatisticsPanel from '../components/StatisticsPanel';

type AnalysisPageProps = {
  /** Data e hora local de agora; injetável para testes. */
  now?: string;
  timeZone: string;
  /** Abre Categorias, onde se marca o que é essencial (ADR 0040). */
  onChooseEssential?: () => void;
};

/** Análise financeira: os indicadores (ADRs 0030 e 0040). A evolução dos próximos meses fica no Planejamento (ADR 0038). */
export default function AnalysisPage({ now, timeZone, onChooseEssential }: AnalysisPageProps) {
  const { version } = useFinanceData();
  const month = (now ?? nowLocalDateTime()).slice(0, 7);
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
          <p className="mt-0.5 text-xs text-finno-muted">Seus números até aqui, só com o que você já lançou.</p>
        </div>
      </div>
      <StatisticsPanel
        error={statistics.error}
        loading={statistics.loading}
        onChooseEssential={onChooseEssential}
        onRetry={statistics.reload}
        statistics={statistics.data}
      />
    </>
  );
}
