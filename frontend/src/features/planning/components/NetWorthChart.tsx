import { TrendingDown, TrendingUp } from 'lucide-react';
import { positionIn, scaleWithZero } from '../../../shared/lib/chart';
import { formatBRL, formatChange, formatShortMonth } from '../../../shared/lib/format';
import type { ProjectionMonth } from '../../analysis/model/analysis';
import MonthChart from './MonthChart';

type NetWorthChartProps = {
  months: ProjectionMonth[];
  /** Saldo total de hoje, ponto de partida da projeção. */
  todayCents: number;
  selectedMonth: string;
  onSelect: (month: string) => void;
};

const signed = (cents: number) => formatBRL(cents, { signed: cents !== 0 });

/** Patrimônio previsto no fim de cada mês, com quanto ele cresce ou diminui a partir de hoje (ADR 0034). */
export default function NetWorthChart({ months, todayCents, selectedMonth, onSelect }: NetWorthChartProps) {
  if (months.length === 0) {
    return null;
  }
  const last = months[months.length - 1];
  const until = `${formatShortMonth(last.month)}/${last.month.slice(0, 4)}`;
  const growth = last.endBalanceCents - todayCents;
  // Acima de 100%, ou partindo de um saldo negativo, a porcentagem não ajuda a ler o valor.
  const change = growth !== 0 && Math.abs(growth) <= todayCents ? formatChange(last.endBalanceCents, todayCents) : null;
  const scale = scaleWithZero(months.map(month => month.endBalanceCents));
  const points = months.map((month, index) => ({
    x: ((index + 0.5) / months.length) * 100,
    y: 100 - positionIn(scale, month.endBalanceCents),
  }));
  const line = `M${points.map(point => `${point.x} ${point.y}`).join(' L')}`;
  const zero = 100 - positionIn(scale, 0);
  const changeIn = (index: number) => months[index].endBalanceCents - (index === 0 ? todayCents : months[index - 1].endBalanceCents);
  const Trend = growth < 0 ? TrendingDown : TrendingUp;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <p className={`flex items-center gap-2 text-lg font-semibold ${growth > 0 ? 'text-finno-green' : growth < 0 ? 'text-finno-red' : ''}`}>
          {growth !== 0 && <Trend aria-hidden="true" className="shrink-0" size={20} />}
          <span>
            {growth === 0 ? `Fica igual até ${until}` : `${growth > 0 ? 'Cresce' : 'Diminui'} ${formatBRL(Math.abs(growth))} até ${until}`}
            {change && <span className="ml-2 whitespace-nowrap text-sm font-medium">({change})</span>}
          </span>
        </p>
        <dl className="flex gap-6 text-xs">
          <div><dt className="text-finno-muted">Hoje</dt><dd className="num font-semibold">{formatBRL(todayCents)}</dd></div>
          <div><dt className="text-finno-muted">Fim de {until}</dt><dd className="num font-semibold">{formatBRL(last.endBalanceCents)}</dd></div>
        </dl>
      </div>
      <MonthChart
        describe={index => `patrimônio de ${formatBRL(months[index].endBalanceCents)} no fim do mês`}
        label="Patrimônio previsto por mês"
        months={months.map(month => month.month)}
        onSelect={onSelect}
        overlay={(
          <>
            <svg className="absolute inset-0 size-full" preserveAspectRatio="none" viewBox="0 0 100 100">
              <path className="fill-finno-green/10" d={`${line} L${points[points.length - 1].x} ${zero} L${points[0].x} ${zero} Z`} />
              <path className="fill-none stroke-finno-green" d={line} strokeLinejoin="round" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
            {points.map((point, index) => (
              <span
                className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-finno-panel bg-finno-green ${months[index].month === selectedMonth ? 'size-3.5' : 'size-2.5'}`}
                key={months[index].month}
                style={{ left: `${point.x}%`, top: `${point.y}%` }}
              />
            ))}
          </>
        )}
        scale={scale}
        selectedMonth={selectedMonth}
        tooltip={index => [
          { label: 'Fim do mês', value: formatBRL(months[index].endBalanceCents) },
          { label: index === 0 ? 'Desde hoje' : 'No mês', value: signed(changeIn(index)) },
        ]}
      />
    </div>
  );
}
