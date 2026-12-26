import { formatBRL } from '../../../shared/lib/format';
import type { DailyBudget } from '../model/dailyBudget';

/** A conta do limite, linha a linha: receitas − economia − contas separadas, dividido pelos dias (ADR 0036). */
export default function LimitBreakdown({ budget, onOpenPlanning }: { budget: DailyBudget; onOpenPlanning: () => void }) {
  const savingsLabel = !budget.hasSavingsGoal
    ? 'Economia (sem meta de Poupança)'
    : `Economia, da meta de Poupança${budget.savingsPercent === null ? '' : ` (${budget.savingsPercent}%)`}`;
  const minus = (value: number) => (value === 0 ? formatBRL(0) : formatBRL(-value, { signed: true }));
  const rows = [
    { label: 'Receitas do mês', value: formatBRL(budget.incomeCents), tone: 'text-finno-green' },
    { label: savingsLabel, value: minus(budget.savingsCents), tone: '' },
    { label: 'Contas planejadas e parcelas', value: minus(budget.committedCents), tone: '' },
    { label: 'Livre para o dia a dia', value: formatBRL(budget.freeCents), tone: budget.freeCents < 0 ? 'text-finno-red' : '' },
    { label: `Limite inicial por dia (÷ ${budget.days.length})`, value: formatBRL(budget.baseLimitCents), tone: 'text-finno-yellow' },
  ];
  return (
    <section aria-labelledby="calendar-breakdown-title" className="panel flex flex-wrap gap-x-10 gap-y-4">
      <div className="min-w-0 flex-[1_1_320px]">
        <h2 className="text-[15px] font-semibold" id="calendar-breakdown-title">Como chegamos ao limite</h2>
        <dl className="mt-1 flex flex-col divide-y divide-finno-line-soft">
          {rows.map(row => (
            <div className="flex justify-between gap-3 py-2" key={row.label}>
              <dt className="text-finno-muted">{row.label}</dt>
              <dd className={`num whitespace-nowrap font-medium ${row.tone}`}>{row.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-2 text-[13px] leading-normal text-finno-muted">
        <h3 className="font-semibold text-finno-ink">O limite se ajusta</h3>
        <p>O que resta do mês é dividido de novo, a cada dia, pelos dias que faltam: gastar menos num dia aumenta os próximos, e gastar mais os diminui.</p>
        <p>As despesas do Planejamento e as parcelas do cartão saem antes da conta. Compras à vista no cartão contam no dia da compra. O que entra ou sai da reserva e dos investimentos fica de fora.</p>
        <button
          className="mt-1 self-start rounded-md py-1 font-semibold text-finno-green underline-offset-2 hover:underline"
          onClick={onOpenPlanning}
          type="button"
        >
          {budget.hasSavingsGoal ? 'Mudar a meta ou as contas no Planejamento' : 'Criar uma meta de Poupança no Planejamento'}
        </button>
      </div>
    </section>
  );
}
