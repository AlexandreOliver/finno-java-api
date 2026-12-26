import { useState, type ReactNode } from 'react';
import { formatAxis, positionIn, type Scale } from '../../../shared/lib/chart';
import { formatMonthLabel, formatShortMonth } from '../../../shared/lib/format';

type MonthChartProps = {
  /** Nome do gráfico, para leitores de tela. */
  label: string;
  months: string[];
  scale: Scale;
  /** Mês escolhido na tela, destacado em todos os gráficos. */
  selectedMonth: string;
  onSelect: (month: string) => void;
  /** Valores do mês em uma frase, lidos junto com o nome dele. */
  describe: (index: number) => string;
  /** Barras do mês, posicionadas dentro da coluna. */
  column?: (index: number) => ReactNode;
  /** Desenho sobre todas as colunas, como uma linha; a coluna `i` tem centro em (i + 0,5) / n. */
  overlay?: ReactNode;
  /** Meses sem renda planejada, com um fundo listrado (ADR 0039). */
  noIncome?: ReadonlySet<string>;
  tooltip: (index: number) => { label: string; value: string; color?: string }[];
};

/** O fundo dos meses sem renda planejada, também na legenda. */
export const NO_INCOME_PATTERN = 'repeating-linear-gradient(135deg, rgb(255 255 255 / 0.09) 0 2px, transparent 2px 7px)';

/**
 * Base dos gráficos do Planejamento (ADR 0034): o eixo, uma coluna por mês e o balão. Passar o mouse
 * ou focar mostra os valores; clicar escolhe o mês.
 */
export default function MonthChart({ label, months, scale, selectedMonth, onSelect, describe, column, overlay, noIncome, tooltip }: MonthChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const left = active === null ? 0 : ((active + 0.5) / months.length) * 100;
  // O balão alinha à esquerda ou à direita perto das bordas para não sair do gráfico.
  const tooltipAlign = left < 34 ? 'translate-x-0' : left > 66 ? '-translate-x-full' : '-translate-x-1/2';

  return (
    <div className="grid grid-cols-[48px_minmax(0,1fr)] gap-2 pt-1.5">
      <div aria-hidden="true" className="num relative h-52 text-[11px] leading-none text-finno-muted">
        {scale.ticks.map(tick => (
          <span className="absolute right-0 translate-y-1/2 whitespace-nowrap" key={tick} style={{ bottom: `${positionIn(scale, tick)}%` }}>
            {formatAxis(tick / 100)}
          </span>
        ))}
      </div>
      <div aria-label={label} className="relative flex" role="group">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-52">
          {scale.ticks.map(tick => (
            <span
              className={`absolute inset-x-0 border-t ${tick === 0 ? 'border-finno-muted/60' : 'border-finno-line'}`}
              key={tick}
              style={{ bottom: `${positionIn(scale, tick)}%` }}
            />
          ))}
        </div>
        {months.map((month, index) => {
          const selected = month === selectedMonth;
          return (
            <button
              aria-label={`${formatMonthLabel(month)}: ${describe(index)}${noIncome?.has(month) ? ', sem renda planejada' : ''}`}
              aria-pressed={selected}
              className={`relative min-w-0 flex-1 rounded-md ${selected ? 'bg-finno-ink/8' : 'hover:bg-finno-ink/4'}`}
              key={month}
              onBlur={() => setActive(null)}
              onClick={() => onSelect(month)}
              onFocus={() => setActive(index)}
              onPointerEnter={() => setActive(index)}
              onPointerLeave={() => setActive(null)}
              type="button"
            >
              {noIncome?.has(month) && <span aria-hidden="true" className="absolute inset-x-0 top-0 h-52" data-testid="no-income" style={{ backgroundImage: NO_INCOME_PATTERN }} />}
              <span className="relative flex h-52 justify-center gap-0.5 px-0.5">{column?.(index)}</span>
              <span className={`block pb-1 pt-1.5 text-[11px] leading-tight ${selected ? 'font-semibold text-finno-ink' : 'text-finno-muted'}`}>
                {formatShortMonth(month)}
                {/* O ano aparece no primeiro mês e a cada janeiro; em colunas estreitas, só os dois últimos dígitos. */}
                <span className="block h-3.5 text-[10px] font-normal text-finno-muted">
                  {(index === 0 || month.endsWith('-01')) && (
                    <><span className="max-sm:hidden">{month.slice(0, 2)}</span>{month.slice(2, 4)}</>
                  )}
                </span>
              </span>
            </button>
          );
        })}
        {overlay && <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-52">{overlay}</div>}
        {active !== null && (
          <div
            className={`pointer-events-none absolute top-1 z-10 whitespace-nowrap rounded-lg border border-finno-line bg-finno-raised px-2.5 py-1.5 text-xs shadow-lg ${tooltipAlign}`}
            data-testid="chart-tooltip"
            style={{ left: `${left}%` }}
          >
            <p className="mb-0.5 text-[11px] text-finno-muted">{formatMonthLabel(months[active])}</p>
            {noIncome?.has(months[active]) && <p className="mb-0.5 text-[11px] text-finno-yellow">Sem renda planejada</p>}
            {tooltip(active).map(row => (
              <p className="flex items-center gap-1.5" key={row.label}>
                {row.color && <span aria-hidden="true" className={`size-2 rounded-[2px] ${row.color}`} />}
                <span className="text-finno-muted">{row.label}</span>
                <span className="num ml-auto pl-3 font-semibold">{row.value}</span>
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
