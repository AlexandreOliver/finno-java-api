import { formatBRL, formatShortMonth } from '../../../shared/lib/format';
import type { BalancePoint } from '../../finance/model';

const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const WIDTH = 1200;
const HEIGHT = 240;

/** Arredonda para cima até um teto "bonito" (1; 1,5; 2; 2,5; 3; 4; 5; 6; 8 × 10^n). */
function niceCeil(value: number): number {
  if (value <= 0) {
    return 1;
  }
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(factor => factor * magnitude >= value) ?? 10;
  return step * magnitude;
}

type BalanceChartProps = {
  points: BalancePoint[];
};

export default function BalanceChart({ points }: BalanceChartProps) {
  if (points.length < 2) {
    return null;
  }

  const first = points[0];
  const last = points[points.length - 1];
  const maxValue = niceCeil(Math.max(...points.map(point => point.balanceCents)) / 100);
  const coords = points.map((point, index) => {
    const x = (index / (points.length - 1)) * WIDTH;
    const y = HEIGHT - (point.balanceCents / 100 / maxValue) * HEIGHT;
    return `${x.toFixed(1)} ${y.toFixed(1)}`;
  });
  const line = `M${coords.join(' L')}`;
  const growth = last.balanceCents - first.balanceCents;
  const labeled = points.filter((_, index) => index % 2 === 0 || index === points.length - 1);

  return (
    <div className="panel flex-[2_1_520px]">
      <div className="mb-3 flex flex-wrap justify-between gap-2">
        <h2 className="text-sm font-semibold">Saldo acumulado em {last.month.slice(0, 4)}</h2>
        <span className={`num text-sm ${growth >= 0 ? 'text-finno-green' : 'text-finno-red'}`}>
          {formatBRL(growth, { signed: true })} desde {formatShortMonth(first.month)}
        </span>
      </div>
      <div className="grid grid-cols-[44px_minmax(0,1fr)] gap-2">
        <div aria-hidden="true" className="num flex h-56 flex-col justify-between text-right text-[11px] text-finno-muted">
          <span>{compact.format(maxValue)}</span>
          <span>{compact.format(maxValue / 2)}</span>
          <span>0</span>
        </div>
        <div className="relative h-56 border-b border-l border-finno-line">
          <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-finno-line" />
          <svg
            aria-label={`Saldo vai de ${formatBRL(first.balanceCents)} em ${formatShortMonth(first.month)} para ${formatBRL(last.balanceCents)} em ${formatShortMonth(last.month)}`}
            className="absolute inset-0 size-full"
            preserveAspectRatio="none"
            role="img"
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          >
            <defs>
              <linearGradient id="balance-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="#4fd08f" stopOpacity="0.35" />
                <stop offset="1" stopColor="#2a9d8f" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={`${line} L${WIDTH} ${HEIGHT} L0 ${HEIGHT} Z`} fill="url(#balance-fill)" />
            <path d={line} fill="none" stroke="#4fd08f" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
          </svg>
          <span className="num absolute top-1 right-1.5 rounded bg-finno-green px-1.5 text-xs font-semibold text-finno-green-ink">
            {formatBRL(last.balanceCents)}
          </span>
        </div>
        <span />
        <div aria-hidden="true" className="num flex justify-between text-[11px] text-finno-muted">
          {labeled.map(point => (
            <span key={point.month}>{formatShortMonth(point.month)}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
