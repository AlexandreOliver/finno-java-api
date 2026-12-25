import { nowLocalDateTime } from '../../../shared/lib/dateTime';
import { useAsync } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import { fetchCriteria } from '../api/analysisApi';
import CriteriaPanel from '../components/CriteriaPanel';
import SimulatorPanel from '../components/SimulatorPanel';

type SimulatorPageProps = {
  /** Data e hora local de agora; injetável para testes. */
  now?: string;
  timeZone: string;
};

/**
 * Simulador de parcelas (ADR 0028): testa uma compra em 1x, 2x, 3x... à esquerda; à direita, os
 * critérios que decidem a recomendação.
 */
export default function SimulatorPage({ now, timeZone }: SimulatorPageProps) {
  const { version } = useFinanceData();
  const today = (now ?? nowLocalDateTime()).slice(0, 10);
  const criteria = useAsync(fetchCriteria, [version], 'Não foi possível carregar os critérios.');

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Simulador de parcelas</h1>
        <p className="mt-0.5 text-xs text-finno-muted">
          Em quantas vezes uma compra cabe nas suas contas, testada contra os seus critérios. Nada é gravado.
        </p>
      </div>
      <div className="flex flex-wrap items-start gap-3.5">
        <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-3.5">
          <SimulatorPanel timeZone={timeZone} today={today} />
        </div>
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-3.5 lg:max-w-[400px]">
          <CriteriaPanel criteria={criteria.data} error={criteria.error} loading={criteria.loading} onRetry={criteria.reload} />
        </div>
      </div>
    </>
  );
}
