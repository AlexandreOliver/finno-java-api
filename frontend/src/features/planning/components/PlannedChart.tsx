import { positionIn, scaleWithZero } from '../../../shared/lib/chart';
import { formatBRL } from '../../../shared/lib/format';
import type { PlannedMonth } from '../model/planned';
import MonthChart from './MonthChart';

type PlannedChartProps = {
  months: PlannedMonth[];
  selectedMonth: string;
  onSelect: (month: string) => void;
  noIncome?: ReadonlySet<string>;
};

const bars = [
  { key: 'revenueCents', label: 'Receitas', color: 'bg-finno-bar-revenue' },
  { key: 'expenseCents', label: 'Despesas', color: 'bg-finno-bar-expense' },
] as const;

/** Receitas e despesas planejadas de cada mês, em duas barras lado a lado (ADR 0034). */
export default function PlannedChart({ months, selectedMonth, onSelect, noIncome }: PlannedChartProps) {
  const scale = scaleWithZero(months.flatMap(month => [month.revenueCents, month.expenseCents]));
  return (
    <div className="flex flex-col gap-2">
      <ul aria-label="Legenda" className="flex gap-4 text-xs text-finno-muted">
        {bars.map(bar => (
          <li className="flex items-center gap-1.5" key={bar.key}>
            <span aria-hidden="true" className={`size-2.5 rounded-[3px] ${bar.color}`} />
            {bar.label}
          </li>
        ))}
      </ul>
      <MonthChart
        column={index => bars.map(bar => (
          <span
            className={`w-full max-w-5 self-end rounded-t-[4px] ${bar.color}`}
            key={bar.key}
            style={{ height: `${positionIn(scale, months[index][bar.key])}%`, minHeight: months[index][bar.key] > 0 ? 2 : 0 }}
          />
        ))}
        describe={index => `receitas ${formatBRL(months[index].revenueCents)}, despesas ${formatBRL(months[index].expenseCents)}`}
        label="Receitas e despesas planejadas por mês"
        months={months.map(month => month.month)}
        noIncome={noIncome}
        onSelect={onSelect}
        scale={scale}
        selectedMonth={selectedMonth}
        tooltip={index => bars.map(bar => ({ label: bar.label, value: formatBRL(months[index][bar.key]), color: bar.color }))}
      />
    </div>
  );
}
