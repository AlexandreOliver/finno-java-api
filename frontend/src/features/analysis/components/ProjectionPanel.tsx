import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { ErrorNote, LoadingNote } from '../../../shared/components/Status';
import { formatBRL, formatMonthLabel } from '../../../shared/lib/format';
import type { Criterion, Projection, ProjectionMonth } from '../model/analysis';
import CheckList from './CheckList';

type ProjectionPanelProps = {
  projection: Projection | null;
  criteria: Criterion[];
  loading: boolean;
  error: string;
  onRetry: () => void;
};

/** Resumo dos critérios de um mês: tudo certo, ou quantos falham de cada peso. */
export function MonthStatus({ month }: { month: Pick<ProjectionMonth, 'checks'> }) {
  const required = month.checks.filter(check => !check.passed && check.required).length;
  const desirable = month.checks.filter(check => !check.passed && !check.required).length;
  if (month.checks.length === 0) {
    return <span className="text-[11px] text-finno-muted">Sem critérios</span>;
  }
  if (required === 0 && desirable === 0) {
    return <span className="whitespace-nowrap rounded-full border border-finno-green/40 px-2 py-0.5 text-[11px] text-finno-green">Tudo certo</span>;
  }
  return (
    <span className="flex flex-wrap justify-end gap-1">
      {required > 0 && (
        <span className="whitespace-nowrap rounded-full border border-finno-red/40 px-2 py-0.5 text-[11px] text-finno-red">
          {required} {required === 1 ? 'obrigatório falha' : 'obrigatórios falham'}
        </span>
      )}
      {desirable > 0 && (
        <span className="whitespace-nowrap rounded-full border border-finno-yellow/40 px-2 py-0.5 text-[11px] text-finno-yellow">
          {desirable} {desirable === 1 ? 'desejável falha' : 'desejáveis falham'}
        </span>
      )}
    </span>
  );
}

/**
 * Projeção dos próximos 12 meses (ADR 0028): a sobra, o disponível e o patrimônio no fim de cada mês, com o
 * resultado dos critérios. Clicar no mês mostra as contas e cada critério.
 */
export default function ProjectionPanel({ projection, criteria, loading, error, onRetry }: ProjectionPanelProps) {
  const [open, setOpen] = useState<string | null>(null);

  return (
    <section aria-labelledby="projection-title" className="panel flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-2.5">
        <h2 className="text-sm font-semibold" id="projection-title">Projeção</h2>
        <span className="text-xs text-finno-muted">os próximos 12 meses, com o lançado, os planejados pendentes e a meta de poupança guardada todo mês</span>
      </div>
      {error && <ErrorNote message={error} onRetry={onRetry} />}
      {!projection && loading && <LoadingNote>Calculando a projeção...</LoadingNote>}
      {projection && (
        <ul aria-label="Meses da projeção" className="flex flex-col">
          {projection.months.map(month => {
            const expanded = open === month.month;
            const id = `projection-${month.month}`;
            return (
              <li className="border-b border-finno-line-soft last:border-b-0" key={month.month}>
                <button
                  aria-controls={id}
                  aria-expanded={expanded}
                  className="flex w-full flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md px-1 py-2.5 text-left hover:bg-finno-raised/60"
                  onClick={() => setOpen(expanded ? null : month.month)}
                  type="button"
                >
                  <span className="flex min-w-[10rem] flex-1 items-center gap-1.5">
                    <ChevronRight aria-hidden="true" className={`shrink-0 text-finno-muted transition-transform ${expanded ? 'rotate-90' : ''}`} size={16} />
                    <span className="text-[13px] font-semibold">{formatMonthLabel(month.month)}</span>
                  </span>
                  <span className="num grid grid-cols-3 gap-x-3 text-right text-xs max-sm:w-full sm:gap-x-4">
                    <span>
                      <span className="block text-[10px] uppercase tracking-wide text-finno-muted">Sobra</span>
                      <span className={month.surplusCents < 0 ? 'text-finno-red' : 'text-finno-ink'}>
                        {formatBRL(month.surplusCents, { signed: month.surplusCents !== 0 })}
                      </span>
                    </span>
                    <span>
                      <span className="block text-[10px] uppercase tracking-wide text-finno-muted">Disponível</span>
                      <span className={month.availableCents < 0 ? 'text-finno-red' : 'text-finno-ink'}>{formatBRL(month.availableCents)}</span>
                    </span>
                    <span>
                      <span className="block text-[10px] uppercase tracking-wide text-finno-muted">Patrimônio</span>
                      <span className={month.endBalanceCents < 0 ? 'text-finno-red' : 'text-finno-ink'}>{formatBRL(month.endBalanceCents)}</span>
                    </span>
                  </span>
                  <span className="flex w-full justify-end sm:w-44"><MonthStatus month={month} /></span>
                </button>
                {expanded && (
                  <div className="flex flex-col gap-3 pb-3 pl-6" id={id}>
                    <dl className="num grid grid-cols-3 gap-2 text-xs">
                      <div><dt className="text-[10px] uppercase tracking-wide text-finno-muted">Entradas</dt><dd className="text-finno-green">{formatBRL(month.revenueCents)}</dd></div>
                      <div><dt className="text-[10px] uppercase tracking-wide text-finno-muted">Saídas</dt><dd className="text-finno-red">{formatBRL(month.expenseCents)}</dd></div>
                      <div><dt className="text-[10px] uppercase tracking-wide text-finno-muted">Parcelas</dt><dd>{formatBRL(month.installmentsCents)}</dd></div>
                      <div><dt className="text-[10px] uppercase tracking-wide text-finno-muted">Reserva</dt><dd>{formatBRL(month.reserveCents)}</dd></div>
                      <div><dt className="text-[10px] uppercase tracking-wide text-finno-muted">Investido</dt><dd>{formatBRL(month.investedCents)}</dd></div>
                      <div><dt className="text-[10px] uppercase tracking-wide text-finno-muted">A guardar</dt><dd>{formatBRL(month.plannedSavingsCents)}</dd></div>
                    </dl>
                    {month.missingSavingsCents > 0 && (
                      <p className="text-xs text-finno-yellow">
                        A meta de poupança não cabe neste mês: faltam {formatBRL(month.missingSavingsCents)} no disponível.
                      </p>
                    )}
                    <CheckList checks={month.checks} criteria={criteria} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
