import { ChevronLeft, ChevronRight } from 'lucide-react';
import { nextMonthOf, previousMonthOf } from '../../features/finance/summary';
import { formatMonthLabel } from '../lib/format';

type MonthNavigatorProps = {
  /** Mês exibido, como "2026-12". */
  month: string;
  onChange: (month: string) => void;
  /** Primeiro mês permitido; a seta de voltar para nele. */
  min?: string;
  /** Último mês permitido; a seta de avançar para nele. */
  max?: string;
  /** Classe do mês exibido, para destacá-lo como título. */
  labelClassName?: string;
};

/** Setas para andar de mês em mês, com o nome do mês entre elas. */
export default function MonthNavigator({ month, onChange, min, max, labelClassName = 'text-[13px] font-semibold' }: MonthNavigatorProps) {
  const arrow = 'grid size-9 shrink-0 place-items-center rounded-md text-finno-muted hover:bg-finno-raised hover:text-finno-ink disabled:opacity-30 disabled:hover:bg-transparent';
  return (
    <>
      <button
        aria-label="Mês anterior"
        className={arrow}
        disabled={min !== undefined && month <= min}
        onClick={() => onChange(previousMonthOf(month))}
        type="button"
      >
        <ChevronLeft aria-hidden="true" size={16} />
      </button>
      <span aria-live="polite" className={`whitespace-nowrap px-1 text-center sm:min-w-[9.5rem] ${labelClassName}`}>
        {formatMonthLabel(month)}
      </span>
      <button
        aria-label="Próximo mês"
        className={arrow}
        disabled={max !== undefined && month >= max}
        onClick={() => onChange(nextMonthOf(month))}
        type="button"
      >
        <ChevronRight aria-hidden="true" size={16} />
      </button>
    </>
  );
}
