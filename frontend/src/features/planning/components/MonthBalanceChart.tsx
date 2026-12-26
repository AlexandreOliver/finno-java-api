import { positionIn, scaleWithZero } from '../../../shared/lib/chart';
import { formatBRL } from '../../../shared/lib/format';
import { noIncomeMonths, type ProjectionMonth } from '../../analysis/model/analysis';
import MonthChart from './MonthChart';

type MonthBalanceChartProps = {
  months: ProjectionMonth[];
  selectedMonth: string;
  onSelect: (month: string) => void;
};

const signed = (cents: number) => formatBRL(cents, { signed: cents !== 0 });

/** Saldo previsto de cada mês (receitas menos despesas): acima de zero sobra, abaixo falta (ADR 0034). */
export default function MonthBalanceChart({ months, selectedMonth, onSelect }: MonthBalanceChartProps) {
  const scale = scaleWithZero(months.map(month => month.surplusCents));
  const zero = positionIn(scale, 0);
  const negative = months.filter(month => month.surplusCents < 0).length;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-finno-muted">
        {negative === 0
          ? 'Nenhum mês fecha no negativo.'
          : `${negative} de ${months.length} meses ${negative === 1 ? 'fecha' : 'fecham'} no negativo.`}
      </p>
      <MonthChart
        column={index => {
          const cents = months[index].surplusCents;
          const height = Math.abs(positionIn(scale, cents) - zero);
          return (
            <span
              className={`absolute w-[calc(100%-4px)] max-w-5 ${cents < 0 ? 'rounded-b-[4px] bg-finno-bar-expense' : 'rounded-t-[4px] bg-finno-bar-revenue'}`}
              style={{ bottom: `${cents < 0 ? zero - height : zero}%`, height: `${height}%`, minHeight: cents === 0 ? 0 : 2 }}
            />
          );
        }}
        describe={index => `saldo de ${signed(months[index].surplusCents)}`}
        label="Saldo previsto de cada mês"
        months={months.map(month => month.month)}
        noIncome={noIncomeMonths(months)}
        onSelect={onSelect}
        scale={scale}
        selectedMonth={selectedMonth}
        tooltip={index => [
          { label: 'Receitas', value: formatBRL(months[index].revenueCents) },
          { label: 'Despesas', value: formatBRL(months[index].expenseCents) },
          { label: 'Saldo', value: signed(months[index].surplusCents) },
        ]}
      />
    </div>
  );
}
