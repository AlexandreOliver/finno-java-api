import { formatBRL, formatMonthLabel, formatShortMonth } from '../../../shared/lib/format';
import type { AccountMonthPoint } from '../../overview/model/summary';

const compact = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

type AccountBalanceBarsProps = {
  points: AccountMonthPoint[];
  /** Mês da abertura, como "2026-06"; os meses anteriores aparecem como "—". */
  openedMonth: string;
  selectedMonth: string;
  onSelect: (month: string) => void;
};

/**
 * Saldo da conta no fim de cada mês do ano, em barras. Cada barra é um botão: escolher um mês
 * atualiza os números acima do gráfico. Saldos negativos aparecem em vermelho, com a barra
 * proporcional ao valor absoluto.
 */
export default function AccountBalanceBars({ points, openedMonth, selectedMonth, onSelect }: AccountBalanceBarsProps) {
  const max = Math.max(1, ...points.filter(point => point.month >= openedMonth).map(point => Math.abs(point.balanceCents)));

  return (
    <div aria-label="Saldo no fim de cada mês" className="flex h-44 items-stretch gap-0.5 border-b border-finno-line" role="group">
      {points.map(point => {
        const before = point.month < openedMonth;
        const selected = point.month === selectedMonth;
        const negative = point.balanceCents < 0;
        const height = before ? 0 : Math.max(2, (Math.abs(point.balanceCents) / max) * 100);
        const tone = negative
          ? (selected ? 'bg-finno-red' : 'bg-finno-red/40')
          : (selected ? 'bg-finno-green' : 'bg-[#2c5c44]');
        const label = before
          ? `${formatMonthLabel(point.month)}: a conta ainda não existia`
          : `${formatMonthLabel(point.month)}: ${formatBRL(point.balanceCents)}`;
        return (
          <button
            aria-label={label}
            aria-pressed={selected}
            className="flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-t-md pt-1 outline-none hover:bg-finno-raised/50 focus-visible:ring-2 focus-visible:ring-finno-green/60"
            key={point.month}
            onClick={() => onSelect(point.month)}
            type="button"
          >
            <span className={`num truncate text-[11px] ${before ? 'text-[#5d6f66]' : selected ? 'text-finno-ink' : 'text-finno-muted'}`}>
              {before ? '—' : `${negative ? '−' : ''}${compact.format(Math.abs(point.balanceCents) / 100)}`}
            </span>
            <span className="flex min-h-0 w-full flex-1 items-end justify-center">
              {before ? (
                <span className="h-0.5 w-3/5 bg-finno-line" />
              ) : (
                <span className={`w-3/5 rounded-t-[5px] ${tone}`} style={{ height: `${height}%` }} />
              )}
            </span>
            <span className={`num pb-1 text-[11px] ${selected ? 'font-semibold text-finno-ink' : 'text-finno-muted'}`}>
              {formatShortMonth(point.month)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
