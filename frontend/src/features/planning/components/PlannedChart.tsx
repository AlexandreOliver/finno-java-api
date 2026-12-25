import { useState } from 'react';
import { formatAxis, niceCeil } from '../../../shared/lib/chart';
import { formatBRL, formatMonthLabel, formatShortMonth } from '../../../shared/lib/format';
import type { PlannedMonth } from '../model/planned';

type PlannedChartProps = {
  months: PlannedMonth[];
  /** Mês mostrado na lista, destacado no gráfico. */
  selectedMonth: string;
  onSelect: (month: string) => void;
};

const bars = [
  { key: 'revenueCents', label: 'Receitas', color: 'bg-finno-bar-revenue' },
  { key: 'expenseCents', label: 'Despesas', color: 'bg-finno-bar-expense' },
] as const;

/**
 * Receitas e despesas planejadas de cada mês, em duas barras lado a lado (ADR 0034). Passar o
 * mouse ou focar mostra os valores; clicar escolhe o mês da lista.
 */
export default function PlannedChart({ months, selectedMonth, onSelect }: PlannedChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const max = niceCeil(Math.max(0, ...months.flatMap(month => [month.revenueCents, month.expenseCents])) / 100);
  const active = activeIndex === null ? null : months[activeIndex];
  const position = activeIndex === null ? 0 : ((activeIndex + 0.5) / months.length) * 100;
  // O balão alinha à esquerda ou à direita perto das bordas para não sair do gráfico.
  const tooltipAlign = position < 25 ? 'translate-x-0' : position > 75 ? '-translate-x-full' : '-translate-x-1/2';

  return (
    <div className="flex flex-col gap-3">
      <ul aria-label="Legenda" className="flex gap-4 text-xs text-finno-muted">
        {bars.map(bar => (
          <li className="flex items-center gap-1.5" key={bar.key}>
            <span aria-hidden="true" className={`size-2.5 rounded-[3px] ${bar.color}`} />
            {bar.label}
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-[44px_minmax(0,1fr)] gap-2">
        <div aria-hidden="true" className="num flex h-52 flex-col justify-between text-right text-[11px] leading-none text-finno-muted">
          <span>{formatAxis(max)}</span>
          <span>{formatAxis(max / 2)}</span>
          <span>0</span>
        </div>
        <div aria-label="Receitas e despesas planejadas por mês" className="relative flex" role="group">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-52 border-y border-finno-line">
            <div className="absolute inset-x-0 top-1/2 border-t border-finno-line" />
          </div>
          {months.map((month, index) => {
            const selected = month.month === selectedMonth;
            return (
              <button
                aria-label={`${formatMonthLabel(month.month)}: receitas ${formatBRL(month.revenueCents)}, despesas ${formatBRL(month.expenseCents)}`}
                aria-pressed={selected}
                className={`relative min-w-0 flex-1 rounded-md ${selected ? 'bg-finno-raised' : 'hover:bg-finno-raised/50'}`}
                key={month.month}
                onBlur={() => setActiveIndex(null)}
                onClick={() => onSelect(month.month)}
                onFocus={() => setActiveIndex(index)}
                onPointerEnter={() => setActiveIndex(index)}
                onPointerLeave={() => setActiveIndex(null)}
                type="button"
              >
                <span className="flex h-52 items-end justify-center gap-0.5 px-0.5">
                  {bars.map(bar => (
                    <span
                      className={`w-full max-w-5 rounded-t-[4px] ${bar.color}`}
                      key={bar.key}
                      style={{ height: `${(month[bar.key] / 100 / max) * 100}%`, minHeight: month[bar.key] > 0 ? 2 : 0 }}
                    />
                  ))}
                </span>
                <span className={`block pb-1 pt-1.5 text-[11px] leading-tight ${selected ? 'font-semibold text-finno-ink' : 'text-finno-muted'}`}>
                  {formatShortMonth(month.month)}
                  {/* O ano aparece no primeiro mês e a cada janeiro; no celular, só os dois últimos dígitos. */}
                  <span className="block h-3.5 text-[10px] font-normal text-finno-muted">
                    {(index === 0 || month.month.endsWith('-01')) && (
                      <><span className="max-sm:hidden">{month.month.slice(0, 2)}</span>{month.month.slice(2, 4)}</>
                    )}
                  </span>
                </span>
              </button>
            );
          })}
          {active && (
            <div
              className={`pointer-events-none absolute top-1 z-10 whitespace-nowrap rounded-lg border border-finno-line bg-finno-raised px-2.5 py-1.5 text-xs shadow-lg ${tooltipAlign}`}
              data-testid="planned-tooltip"
              style={{ left: `${position}%` }}
            >
              <p className="mb-0.5 text-[11px] text-finno-muted">{formatMonthLabel(active.month)}</p>
              {bars.map(bar => (
                <p className="flex items-center gap-1.5" key={bar.key}>
                  <span aria-hidden="true" className={`size-2 rounded-[2px] ${bar.color}`} />
                  <span className="text-finno-muted">{bar.label}</span>
                  <span className="num ml-auto pl-3 font-semibold">{formatBRL(active[bar.key])}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
