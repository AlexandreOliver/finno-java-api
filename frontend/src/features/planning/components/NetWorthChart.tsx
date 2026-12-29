import { TrendingDown, TrendingUp } from 'lucide-react';
import { positionIn, scaleWithZero } from '../../../shared/lib/chart';
import { formatBRL, formatChange, formatShortMonth } from '../../../shared/lib/format';
import type { BalanceParts } from '../../accounts/model/account';
import { noIncomeMonths, type ProjectionMonth } from '../../analysis/model/analysis';
import MonthChart, { NO_INCOME_PATTERN } from './MonthChart';

type NetWorthChartProps = {
  months: ProjectionMonth[];
  /** O saldo de hoje, ponto de partida da projeção. */
  today: BalanceParts;
  selectedMonth: string;
  onSelect: (month: string) => void;
};

const signed = (cents: number) => formatBRL(cents, { signed: cents !== 0 });

const monthYear = (month: string) => `${formatShortMonth(month)}/${month.slice(0, 4)}`;

/** O que a previsão do disponível precisa explicar: a meta que não cabe e o disponível negativo. */
function warnings(months: ProjectionMonth[]): string[] {
  const lines: string[] = [];
  const missing = months.filter(month => month.missingSavingsCents > 0);
  if (missing.length > 0) {
    lines.push(`A meta de poupança não cabe em ${monthYear(missing[0].month)}: faltam ${formatBRL(missing[0].missingSavingsCents)} no disponível.${
      missing.length > 1 ? ` O mesmo acontece em mais ${missing.length - 1} ${missing.length === 2 ? 'mês' : 'meses'}.` : ''}`);
  }
  const negative = months.find(month => month.hasIncome && month.availableCents < 0);
  if (negative) {
    lines.push(`O disponível fica negativo em ${monthYear(negative.month)}: as despesas previstas passam do que você teria sem mexer na reserva e nos investimentos.`);
  }
  return lines;
}

/** O que cobre as despesas nos meses sem renda planejada, e até quando (ADR 0039). */
function noIncomeNote(months: ProjectionMonth[]): string {
  const without = months.filter(month => !month.hasIncome);
  if (without.length === 0) {
    return '';
  }
  const first = months.indexOf(without[0]);
  const together = without.every((month, index) => months[first + index] === month);
  const last = without[without.length - 1];
  const where = without.length === 1
    ? `em ${monthYear(without[0].month)}`
    : together ? `de ${monthYear(without[0].month)} a ${monthYear(last.month)}` : `em ${without.length} meses`;
  const used = without.find(month => month.reserveUsedCents > 0);
  const short = without.find(month => month.availableCents < 0);
  let cover = 'o disponível cobre as despesas previstas.';
  if (short) {
    cover = `${used ? `a reserva entra em uso em ${monthYear(used.month)} e não basta` : 'o disponível não basta, e não há reserva para usar,'} em ${monthYear(short.month)}: faltariam ${formatBRL(-short.availableCents)}.`;
  } else if (used) {
    cover = `a reserva entra em uso em ${monthYear(used.month)} e cobre as despesas até ${monthYear(last.month)}, quando restariam ${formatBRL(last.reserveCents)}.`;
  }
  return `Sem renda planejada ${where}: ${cover} Quando você planejar o salário desses meses, a previsão se ajusta.`;
}

/**
 * Patrimônio previsto no fim de cada mês, com quanto ele cresce ou diminui a partir de hoje (ADR 0034),
 * e a linha do disponível, que supõe a meta de poupança guardada nos meses com renda (ADRs 0037 e 0039).
 */
export default function NetWorthChart({ months, today, selectedMonth, onSelect }: NetWorthChartProps) {
  if (months.length === 0) {
    return null;
  }
  const todayCents = today.totalCents;
  const last = months[months.length - 1];
  const until = `${formatShortMonth(last.month)}/${last.month.slice(0, 4)}`;
  const growth = last.endBalanceCents - todayCents;
  // Acima de 100%, ou partindo de um saldo negativo, a porcentagem não ajuda a ler o valor.
  const change = growth !== 0 && Math.abs(growth) <= todayCents ? formatChange(last.endBalanceCents, todayCents) : null;
  const scale = scaleWithZero(months.flatMap(month => [month.endBalanceCents, month.availableCents]));
  const points = months.map((month, index) => ({
    x: ((index + 0.5) / months.length) * 100,
    y: 100 - positionIn(scale, month.endBalanceCents),
  }));
  const line = `M${points.map(point => `${point.x} ${point.y}`).join(' L')}`;
  const availableLine = `M${months.map((month, index) => `${points[index].x} ${100 - positionIn(scale, month.availableCents)}`).join(' L')}`;
  // Sem reserva, investimentos à parte nem meta de poupança, as duas linhas seriam a mesma.
  const divided = today.availableCents !== todayCents || months.some(month => month.availableCents !== month.endBalanceCents);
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
        <dl className="grid grid-cols-[auto_auto_auto] gap-x-5 gap-y-0.5 text-xs">
          <div className="contents text-finno-muted"><dt className="sr-only">Colunas</dt><dd className="col-start-2">Hoje</dd><dd>Fim de {until}</dd></div>
          {[
            { label: 'Patrimônio', dot: 'text-finno-green', from: todayCents, to: last.endBalanceCents },
            ...(divided ? [{ label: 'Disponível', dot: 'text-finno-blue', from: today.availableCents, to: last.availableCents }] : []),
          ].map(row => (
            <div className="contents" key={row.label}>
              <dt className="text-finno-muted"><span aria-hidden="true" className={row.dot}>● </span>{row.label}</dt>
              <dd className="num font-semibold">{formatBRL(row.from)}</dd>
              <dd className="num font-semibold">{formatBRL(row.to)}</dd>
            </div>
          ))}
        </dl>
      </div>
      <MonthChart
        describe={index => `patrimônio de ${formatBRL(months[index].endBalanceCents)} no fim do mês${divided ? `, ${formatBRL(months[index].availableCents)} disponível` : ''}`}
        label="Patrimônio previsto por mês"
        months={months.map(month => month.month)}
        noIncome={noIncomeMonths(months)}
        onSelect={onSelect}
        overlay={(
          <>
            <svg className="absolute inset-0 size-full" preserveAspectRatio="none" viewBox="0 0 100 100">
              <path className="fill-finno-green/10" d={`${line} L${points[points.length - 1].x} ${zero} L${points[0].x} ${zero} Z`} />
              <path className="fill-none stroke-finno-green" d={line} strokeLinejoin="round" strokeWidth="2" vectorEffect="non-scaling-stroke" />
              {divided && <path className="fill-none stroke-finno-blue" d={availableLine} strokeLinejoin="round" strokeWidth="2" vectorEffect="non-scaling-stroke" />}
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
          { label: 'Patrimônio', value: formatBRL(months[index].endBalanceCents), color: 'bg-finno-green' },
          { label: index === 0 ? 'Desde hoje' : 'No mês', value: signed(changeIn(index)) },
          ...(divided ? [
            { label: 'Disponível', value: formatBRL(months[index].availableCents), color: 'bg-finno-blue' },
            { label: 'Reserva', value: formatBRL(months[index].reserveCents) },
            { label: 'Investido', value: formatBRL(months[index].investedCents) },
            ...(months[index].receivableCents ? [{ label: 'A receber', value: formatBRL(months[index].receivableCents) }] : []),
          ] : []),
          ...(months[index].plannedSavingsCents > 0 ? [{ label: 'A guardar no mês', value: formatBRL(months[index].plannedSavingsCents) }] : []),
          ...(months[index].reserveUsedCents > 0 ? [{ label: 'Usado da reserva', value: formatBRL(months[index].reserveUsedCents) }] : []),
        ]}
      />
      {noIncomeNote(months) && (
        <p className="flex gap-2 text-xs text-finno-muted">
          <span aria-hidden="true" className="mt-0.5 size-3 shrink-0 rounded-[3px] border border-finno-line" style={{ backgroundImage: NO_INCOME_PATTERN }} />
          <span>{noIncomeNote(months)}</span>
        </p>
      )}
      {warnings(months).map(line => <p className="text-xs text-finno-yellow" key={line}>{line}</p>)}
    </div>
  );
}
