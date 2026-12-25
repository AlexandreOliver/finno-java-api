import { formatBRL, formatDayMonth } from '../../../shared/lib/format';
import type { PlannedOccurrence } from '../model/planned';

type OccurrenceListProps = {
  occurrences: PlannedOccurrence[];
  label: string;
  onRealize: (occurrence: PlannedOccurrence) => void;
  onSkip: (occurrence: PlannedOccurrence) => void;
  onReopen: (occurrence: PlannedOccurrence) => void;
  /** Ocorrência com uma gravação em andamento. */
  busyKey?: string | null;
};

/** Chave única de uma ocorrência: o planejado e a data. */
export const occurrenceKey = (occurrence: Pick<PlannedOccurrence, 'plannedItemId' | 'dueOn'>) =>
  `${occurrence.plannedItemId}:${occurrence.dueOn}`;

/**
 * Ocorrências de planejados (ADR 0026), com as ações de cada uma: lançar ou pular uma pendente,
 * desfazer o pulo de uma pulada. Uma lançada mostra o valor do lançamento quando ele mudou.
 */
export default function OccurrenceList({ occurrences, label, onRealize, onSkip, onReopen, busyKey }: OccurrenceListProps) {
  const action = 'h-8 rounded-md px-2.5 text-xs font-semibold disabled:opacity-50';
  return (
    <ul aria-label={label} className="flex flex-col divide-y divide-finno-line-soft">
      {occurrences.map(occurrence => {
        const key = occurrenceKey(occurrence);
        const busy = busyKey === key;
        const signed = occurrence.type === 'ENTRADA' ? occurrence.amountCents : -occurrence.amountCents;
        const changed = occurrence.realizedAmountCents !== null && occurrence.realizedAmountCents !== occurrence.amountCents;
        const done = occurrence.status !== 'PENDING';
        return (
          <li className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2 ${done ? 'opacity-70' : ''}`} key={key}>
            <span className={`num w-11 shrink-0 text-xs ${occurrence.overdue ? 'text-finno-red' : 'text-finno-muted'}`}>
              {formatDayMonth(occurrence.dueOn)}
            </span>
            <span className="min-w-0 flex-[1_1_140px]">
              <span className={`block truncate font-medium ${occurrence.status === 'SKIPPED' ? 'line-through' : ''}`}>
                {occurrence.description}
                {occurrence.installments > 1 && <span className="num ml-1.5 text-xs font-normal text-finno-muted">{occurrence.installments}x</span>}
              </span>
              <span className="block truncate text-xs text-finno-muted">{occurrence.categoryLabel} · {occurrence.accountLabel}</span>
            </span>
            <span className={`num text-right font-medium ${occurrence.type === 'ENTRADA' ? 'text-finno-green' : 'text-finno-ink'}`}>
              {formatBRL(signed, { signed: true })}
              {changed && occurrence.realizedAmountCents !== null && (
                <span className="block text-[11px] font-normal text-finno-muted">lançado {formatBRL(occurrence.realizedAmountCents)}</span>
              )}
            </span>
            <span className="ml-auto flex items-center gap-1.5">
              {occurrence.status === 'PENDING' && (
                <>
                  {occurrence.overdue && (
                    <span className="rounded-full border border-finno-red/40 px-2 py-0.5 text-[11px] text-finno-red">Atrasado</span>
                  )}
                  <button
                    aria-label={`Pular ${occurrence.description} de ${formatDayMonth(occurrence.dueOn)}`}
                    className={`${action} text-finno-muted hover:bg-finno-raised hover:text-finno-ink`}
                    disabled={busy}
                    onClick={() => onSkip(occurrence)}
                    type="button"
                  >
                    Pular
                  </button>
                  <button
                    aria-label={`Lançar ${occurrence.description} de ${formatDayMonth(occurrence.dueOn)}`}
                    className={`${action} bg-finno-green/15 text-finno-green hover:bg-finno-green/25`}
                    disabled={busy}
                    onClick={() => onRealize(occurrence)}
                    type="button"
                  >
                    Lançar
                  </button>
                </>
              )}
              {occurrence.status === 'REALIZED' && (
                <span className="rounded-full border border-finno-line px-2 py-0.5 text-[11px] text-finno-muted">Lançado</span>
              )}
              {occurrence.status === 'SKIPPED' && (
                <>
                  <span className="rounded-full border border-finno-line px-2 py-0.5 text-[11px] text-finno-muted">Pulado</span>
                  <button
                    aria-label={`Desfazer o pulo de ${occurrence.description} de ${formatDayMonth(occurrence.dueOn)}`}
                    className={`${action} text-finno-muted hover:bg-finno-raised hover:text-finno-ink`}
                    disabled={busy}
                    onClick={() => onReopen(occurrence)}
                    type="button"
                  >
                    Desfazer
                  </button>
                </>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
