import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { formatBRL } from '../../../shared/lib/format';

type MonthGroupProps = {
  title: string;
  /** Entradas e saídas previstas do grupo, em centavos. */
  revenueCents: number;
  expenseCents: number;
  /** Quantos planejados o grupo tem e quantos ainda estão pendentes. */
  count: number;
  pendingCount: number;
  expanded: boolean;
  onToggle: () => void;
  /** Destaca o grupo, como o dos atrasados. */
  alert?: boolean;
  children: ReactNode;
};

/**
 * Um mês dos planejados, recolhido: o nome e o resumo de entradas, saídas e saldo. Clicar no nome
 * mostra os planejados do mês.
 */
export default function MonthGroup({
  title, revenueCents, expenseCents, count, pendingCount, expanded, onToggle, alert = false, children,
}: MonthGroupProps) {
  const balance = revenueCents - expenseCents;
  const id = `month-group-${title.replace(/\W+/g, '-').toLowerCase()}`;
  return (
    <div className="border-b border-finno-line-soft last:border-b-0" data-month-group={alert ? 'alert' : 'month'}>
      <button
        aria-controls={id}
        aria-expanded={expanded}
        className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-md px-1 py-2.5 text-left hover:bg-finno-raised/60"
        onClick={onToggle}
        type="button"
      >
        <span className="flex min-w-[11rem] flex-1 items-center gap-1.5">
          <ChevronRight aria-hidden="true" className={`shrink-0 text-finno-muted transition-transform ${expanded ? 'rotate-90' : ''}`} size={16} />
          <span className="min-w-0">
            <span className={`block text-[13px] font-semibold ${alert ? 'text-finno-red' : ''}`}>{title}</span>
            <span className="block text-[11px] text-finno-muted">
              {count === 0
                ? 'Nada planejado'
                : `${count} ${count === 1 ? 'planejado' : 'planejados'}${pendingCount > 0 && pendingCount < count ? `, ${pendingCount} a lançar` : ''}`}
            </span>
          </span>
        </span>
        <span className="num ml-auto grid grid-cols-3 gap-x-4 text-right text-xs">
          <span>
            <span className="block text-[10px] uppercase tracking-wide text-finno-muted">Entradas</span>
            <span className="text-finno-green">{formatBRL(revenueCents)}</span>
          </span>
          <span>
            <span className="block text-[10px] uppercase tracking-wide text-finno-muted">Saídas</span>
            <span className="text-finno-red">{formatBRL(expenseCents)}</span>
          </span>
          <span>
            <span className="block text-[10px] uppercase tracking-wide text-finno-muted">Saldo</span>
            <span className={balance < 0 ? 'text-finno-red' : 'text-finno-ink'}>{formatBRL(balance, { signed: balance !== 0 })}</span>
          </span>
        </span>
      </button>
      {expanded && (
        <div className="pb-2 pl-6" id={id}>
          {children}
        </div>
      )}
    </div>
  );
}
