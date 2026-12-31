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
 * Quanto o saldo da conta mudou em cada mês: entradas menos saídas, mais as transferências
 * recebidas e menos as enviadas. O saldo inicial não entra, porque não é movimento do mês.
 * Com um reembolso de compra de outro mês, só o valor da API está certo (ADR 0042).
 */
export function monthChange(point: AccountMonthPoint): number {
  return point.changeCents ?? point.revenueCents - point.expenseCents + point.transfersInCents - point.transfersOutCents;
}

/**
 * Variação do saldo da conta em cada mês do ano, em barras a partir de uma linha de zero: para
 * cima e em verde quando o saldo subiu, para baixo e em vermelho quando caiu. Cada barra é um
 * botão: escolher um mês atualiza os números acima do gráfico.
 */
export default function AccountBalanceBars({ points, openedMonth, selectedMonth, onSelect }: AccountBalanceBarsProps) {
  const changes = points.filter(point => point.month >= openedMonth).map(monthChange);
  const maxUp = Math.max(0, ...changes);
  const maxDown = Math.max(0, ...changes.map(change => -change));
  // Sem nenhum movimento, a linha de zero fica embaixo, como num gráfico só de altas.
  const up = maxUp === 0 && maxDown === 0 ? 1 : maxUp;

  return (
    <div aria-label="Variação do saldo em cada mês" className="flex h-48 items-stretch gap-0.5" role="group">
      {points.map(point => {
        const before = point.month < openedMonth;
        const selected = point.month === selectedMonth;
        const change = monthChange(point);
        // Altura dentro da metade da barra: a maior alta (ou queda) do ano ocupa a metade inteira.
        const height = change > 0 ? Math.max(3, (change / up) * 100) : change < 0 ? Math.max(3, (-change / maxDown) * 100) : 0;
        const tone = change < 0
          ? (selected ? 'bg-finno-red' : 'bg-finno-red/40')
          : (selected ? 'bg-finno-green' : 'bg-[#2c5c44]');
        const label = before
          ? `${formatMonthLabel(point.month)}: a conta ainda não existia`
          : `${formatMonthLabel(point.month)}: ${change === 0 ? formatBRL(0) : formatBRL(change, { signed: true })}`;
        const sign = change > 0 ? '+' : change < 0 ? '−' : '';
        return (
          <button
            aria-label={label}
            aria-pressed={selected}
            className="flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-md pt-1 outline-none hover:bg-finno-raised/50 focus-visible:ring-2 focus-visible:ring-finno-green/60"
            key={point.month}
            onClick={() => onSelect(point.month)}
            type="button"
          >
            <span className={`num max-w-full truncate text-[11px] ${before ? 'text-[#5d6f66]' : selected ? 'text-finno-ink' : 'text-finno-muted'}`}>
              {before ? '—' : `${sign}${compact.format(Math.abs(change) / 100)}`}
            </span>
            {/* As duas metades crescem na proporção da maior alta e da maior queda do ano. */}
            <span className="flex min-h-0 w-full flex-1 flex-col">
              <span className="flex min-h-0 items-end justify-center" style={{ flex: `${up} 1 0` }}>
                {!before && change > 0 && <span className={`w-3/5 rounded-t-[5px] ${tone}`} style={{ height: `${height}%` }} />}
              </span>
              <span className="h-px w-full shrink-0 bg-finno-line" />
              <span className="flex min-h-0 items-start justify-center" style={{ flex: `${maxDown} 1 0` }}>
                {!before && change < 0 && <span className={`w-3/5 rounded-b-[5px] ${tone}`} style={{ height: `${height}%` }} />}
              </span>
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
