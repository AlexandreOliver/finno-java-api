import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatAxis, niceCeil } from '../../../shared/lib/chart';
import { formatBRL, formatMonthLabel, formatShortMonth } from '../../../shared/lib/format';
import type { BalancePoint } from '../model/summary';

const WIDTH = 1200;
const HEIGHT = 240;

type BalanceChartProps = {
  /** Os meses do ano; os que têm patrimônio e disponível zerados não aparecem. */
  points: BalancePoint[];
  /** Mês escolhido na visão geral, marcado no gráfico. */
  selectedMonth?: string;
  /** Mês corrente: o ponto dele é o saldo de agora, e não o do fim do mês. */
  currentMonth?: string;
  /** Há reserva ou investimentos à parte: mostra também a linha do disponível (ADR 0037). */
  divided?: boolean;
};

/**
 * Patrimônio no fim de cada mês do ano e, quando há reserva ou investimentos à parte, o disponível. Ao passar o mouse (ou o dedo, ou as setas do
 * teclado com o gráfico em foco), mostra o saldo do mês e a variação sobre o anterior. Precisa de ao menos dois meses com saldo.
 */
export default function BalanceChart({ points: allPoints, selectedMonth, currentMonth, divided = false }: BalanceChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const points = allPoints.filter(point => point.balanceCents !== 0 || point.availableCents !== 0);
  if (points.length < 2) {
    return null;
  }

  const first = points[0];
  const last = points[points.length - 1];
  const maxValue = niceCeil(Math.max(...points.map(point => (divided ? Math.max(point.balanceCents, point.availableCents) : point.balanceCents))) / 100);
  /** Posição de cada ponto em porcentagem da área do gráfico. */
  const positions = points.map((point, index) => ({
    left: (index / (points.length - 1)) * 100,
    top: Math.min(100, Math.max(0, 100 - (point.balanceCents / 100 / maxValue) * 100)),
  }));
  const coords = positions.map(({ left, top }) => `${((left / 100) * WIDTH).toFixed(1)} ${((top / 100) * HEIGHT).toFixed(1)}`);
  const line = `M${coords.join(' L')}`;
  const availableLine = `M${points.map((point, index) => {
    const top = Math.min(100, Math.max(0, 100 - (point.availableCents / 100 / maxValue) * 100));
    return `${((positions[index].left / 100) * WIDTH).toFixed(1)} ${((top / 100) * HEIGHT).toFixed(1)}`;
  }).join(' L')}`;
  const selectedIndex = points.findIndex(point => point.month === selectedMonth);

  const active = activeIndex === null ? null : points[activeIndex];
  const activePosition = activeIndex === null ? null : positions[activeIndex];
  // A variação é sobre o mês anterior de verdade, mesmo que ele esteja zerado e fora do gráfico.
  const beforeActive = active ? allPoints[allPoints.indexOf(active) - 1] : undefined;
  const activeChange = active && beforeActive ? active.balanceCents - beforeActive.balanceCents : null;

  function handlePointer(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width === 0) {
      return;
    }
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    setActiveIndex(Math.round(ratio * (points.length - 1)));
  }

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) {
      return;
    }
    event.preventDefault();
    setActiveIndex(index => {
      const start = index ?? (selectedIndex >= 0 ? selectedIndex : points.length - 1);
      return Math.min(points.length - 1, Math.max(0, index === null ? start : start + step));
    });
  }

  // O balão alinha à esquerda ou à direita perto das bordas para não sair do gráfico.
  const tooltipAlign = activePosition === null ? '' : activePosition.left < 15 ? 'translate-x-0' : activePosition.left > 85 ? '-translate-x-full' : '-translate-x-1/2';

  return (
    <div className="panel min-w-0 flex-[2_1_520px]">
      <div className="mb-3 flex flex-wrap justify-between gap-2">
        <h2 className="text-sm font-semibold">{divided ? 'Patrimônio e disponível' : 'Saldo acumulado'} em {last.month.slice(0, 4)}</h2>
        {divided && (
          <span className="flex gap-3 text-xs text-finno-muted">
            <span><span aria-hidden="true" className="text-finno-green">● </span>Patrimônio</span>
            <span><span aria-hidden="true" className="text-finno-blue">● </span>Disponível</span>
          </span>
        )}
      </div>
      <div className="grid grid-cols-[44px_minmax(0,1fr)] gap-2">
        <div aria-hidden="true" className="num flex h-56 flex-col justify-between text-right text-[11px] text-finno-muted">
          <span>{formatAxis(maxValue)}</span>
          <span>{formatAxis(maxValue / 2)}</span>
          <span>0</span>
        </div>
        <div
          aria-label="Saldo por mês. Use as setas para percorrer os meses."
          className="relative h-56 cursor-crosshair touch-pan-y border-b border-l border-finno-line outline-none focus-visible:ring-2 focus-visible:ring-finno-green/60"
          onBlur={() => setActiveIndex(null)}
          onKeyDown={handleKey}
          onPointerDown={handlePointer}
          onPointerLeave={() => setActiveIndex(null)}
          onPointerMove={handlePointer}
          role="group"
          tabIndex={0}
        >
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
            {divided && <path className="fill-none stroke-finno-blue" d={availableLine} strokeWidth="2" vectorEffect="non-scaling-stroke" />}
          </svg>

          {selectedIndex >= 0 && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-finno-green bg-finno-bg"
              style={{ left: `${positions[selectedIndex].left}%`, top: `${positions[selectedIndex].top}%` }}
            />
          )}

          {active && activePosition ? (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 border-l border-finno-ink/30"
                style={{ left: `${activePosition.left}%` }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-finno-green ring-4 ring-finno-green/25"
                style={{ left: `${activePosition.left}%`, top: `${activePosition.top}%` }}
              />
              <div
                className={`pointer-events-none absolute top-1 z-10 whitespace-nowrap rounded-lg border border-finno-line bg-finno-raised px-2.5 py-1.5 shadow-lg ${tooltipAlign}`}
                role="status"
                style={{ left: `${activePosition.left}%` }}
              >
                <p className="text-[11px] text-finno-muted">
                  {formatMonthLabel(active.month)} · {active.month === currentMonth ? 'saldo até agora' : 'saldo no fim do mês'}
                </p>
                <p className="num text-sm font-semibold">{formatBRL(active.balanceCents)}</p>
                {divided && <p className="num text-[11px] text-finno-blue">{formatBRL(active.availableCents)} disponível</p>}
                {activeChange !== null && (
                  <p className={`num text-[11px] ${activeChange > 0 ? 'text-finno-green' : activeChange < 0 ? 'text-finno-red' : 'text-finno-muted'}`}>
                    {activeChange === 0 ? 'sem variação no mês' : `${formatBRL(activeChange, { signed: true })} no mês`}
                  </p>
                )}
              </div>
            </>
          ) : (
            <span className="num pointer-events-none absolute top-1 right-1.5 rounded bg-finno-green px-1.5 text-xs font-semibold text-finno-green-ink">
              {formatBRL(last.balanceCents)}
            </span>
          )}
        </div>
        <span />
        {/* Cada rótulo fica na mesma posição horizontal do seu ponto. Em telas estreitas e com mais de
            seis meses, os pares somem (menos o escolhido e o apontado) para não se encostarem. */}
        <div aria-hidden="true" className="num relative h-4 text-[11px] text-finno-muted">
          {points.map((point, index) => {
            const highlighted = point.month === active?.month || point.month === selectedMonth;
            return (
              <span
                className={`absolute top-0 -translate-x-1/2 whitespace-nowrap ${highlighted ? 'text-finno-ink' : ''} ${
                  points.length > 6 && index % 2 === 1 && !highlighted ? 'max-sm:hidden' : ''
                }`}
                key={point.month}
                style={{ left: `${positions[index].left}%` }}
              >
                {formatShortMonth(point.month)}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
