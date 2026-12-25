import { useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { formatBRL } from '../../../shared/lib/format';

type OverdueGroupProps = {
  count: number;
  revenueCents: number;
  expenseCents: number;
  children: ReactNode;
};

/** Os atrasados de meses anteriores, recolhidos num resumo; clicar mostra cada um. */
export default function OverdueGroup({ count, revenueCents, expenseCents, children }: OverdueGroupProps) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="rounded-lg border border-finno-red/40">
      <button
        aria-controls="planning-overdue"
        aria-expanded={expanded}
        className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-2.5 py-2 text-left hover:bg-finno-raised/60"
        onClick={() => setExpanded(value => !value)}
        type="button"
      >
        <ChevronRight aria-hidden="true" className={`shrink-0 text-finno-muted transition-transform ${expanded ? 'rotate-90' : ''}`} size={16} />
        <span className="flex-1 whitespace-nowrap text-[13px] font-semibold text-finno-red">
          {count} {count === 1 ? 'atrasado' : 'atrasados'} de meses anteriores
        </span>
        <span className="num flex flex-wrap gap-x-3 pl-7 text-xs sm:pl-0">
          {revenueCents > 0 && <span className="text-finno-green">{formatBRL(revenueCents, { signed: true })}</span>}
          {expenseCents > 0 && <span className="text-finno-ink">{formatBRL(-expenseCents, { signed: true })}</span>}
        </span>
      </button>
      {expanded && <div className="px-2.5 pb-1" id="planning-overdue">{children}</div>}
    </div>
  );
}
