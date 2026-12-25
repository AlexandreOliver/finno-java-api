import { ErrorNote } from '../../../shared/components/Status';
import { useAsync } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import { fetchOccurrences } from '../api/plannedApi';
import { addMonths } from '../pages/PlanningPage';
import OccurrenceList from './OccurrenceList';
import { useOccurrenceActions } from './useOccurrenceActions';

type PendingPlannedProps = {
  /** Mês corrente, como "2026-12". */
  month: string;
  timeZone: string;
  now?: string;
  onOpenPlanning?: () => void;
};

/**
 * "A lançar" na visão geral (ADR 0026): os planejados pendentes do mês corrente e os atrasados
 * dos meses anteriores, com lançar e pular. Some quando não há nada pendente.
 */
export default function PendingPlanned({ month, timeZone, now, onOpenPlanning }: PendingPlannedProps) {
  const { version } = useFinanceData();
  const occurrences = useAsync(
    () => fetchOccurrences(addMonths(month, -12), month, timeZone),
    [month, timeZone, version],
    'Não foi possível carregar os planejados.',
  );
  const actions = useOccurrenceActions({ now, timeZone });
  const pending = (occurrences.data ?? []).filter(occurrence => occurrence.status === 'PENDING');

  if (occurrences.error) {
    return <ErrorNote message={occurrences.error} onRetry={occurrences.reload} />;
  }
  if (pending.length === 0 && !actions.notice && !actions.error) {
    return actions.panel ?? null;
  }
  return (
    <section aria-labelledby="pending-planned-title" className="panel flex flex-col gap-1">
      <div className="flex flex-wrap items-baseline gap-x-2.5">
        <h2 className="text-sm font-semibold" id="pending-planned-title">A lançar</h2>
        <span className="text-xs text-finno-muted">planejados deste mês e atrasados</span>
        {onOpenPlanning && (
          <button className="ml-auto font-medium text-finno-green hover:underline" onClick={onOpenPlanning} type="button">
            Ver planejamento
          </button>
        )}
      </div>
      {actions.error && <ErrorNote message={actions.error} />}
      <p aria-live="polite" className={actions.notice ? 'text-xs text-finno-green' : 'sr-only'}>{actions.notice}</p>
      {pending.length > 0 && (
        <OccurrenceList
          busyKey={actions.busyKey}
          label="Planejados a lançar"
          occurrences={pending}
          onRealize={actions.realize}
          onReopen={occurrence => void actions.reopen(occurrence)}
          onSkip={occurrence => void actions.skip(occurrence)}
        />
      )}
      {actions.panel}
    </section>
  );
}
