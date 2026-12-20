import { formatCurrency } from '../../../shared/lib/financeFormat';

interface TransactionChartProps {
  income: number;
  expenses: number;
}

export default function TransactionChart({ income, expenses }: TransactionChartProps) {
  const scale = Math.max(income, expenses, 1);

  return (
    <figure
      aria-label={`Comparação no período: receitas ${formatCurrency(income)}, despesas ${formatCurrency(expenses)}`}
      className="mt-5 space-y-5"
      role="img"
    >
      <div>
        <div className="mb-2 flex justify-between gap-4 text-sm">
          <span className="font-semibold text-finno-ink">Receitas</span>
          <span className="font-bold text-finno-positive">{formatCurrency(income)}</span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-finno-canvas">
          <span
            aria-hidden="true"
            className="block h-full rounded-full bg-finno-positive transition-[width]"
            style={{ width: `${(income / scale) * 100}%` }}
          />
        </div>
      </div>
      <div>
        <div className="mb-2 flex justify-between gap-4 text-sm">
          <span className="font-semibold text-finno-ink">Despesas</span>
          <span className="font-bold text-finno-negative">{formatCurrency(expenses)}</span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-finno-canvas">
          <span
            aria-hidden="true"
            className="block h-full rounded-full bg-finno-negative transition-[width]"
            style={{ width: `${(expenses / scale) * 100}%` }}
          />
        </div>
      </div>
      <figcaption className="text-xs text-finno-muted">
        Comparação dos valores no intervalo selecionado.
      </figcaption>
    </figure>
  );
}
