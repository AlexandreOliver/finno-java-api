import { formatBRL } from '../../../shared/lib/format';
import { describeDate, isIncome, statusOf, type CalendarEntry, type DailyBudget } from '../model/dailyBudget';

function describeEntry(entry: CalendarEntry): string {
  const parts = [entry.categoryLabel];
  if (entry.installments > 1) {
    parts.push(`parcela ${entry.installment} de ${entry.installments}`);
  }
  if (entry.pending) {
    parts.push('planejado, ainda não lançado');
  }
  if (entry.kind === 'COMMITTED') {
    parts.push('separado, não gasta o limite');
  }
  if (entry.kind === 'OUTSIDE_INCOME' || entry.kind === 'OUTSIDE_EXPENSE') {
    parts.push('na reserva ou em investimentos, não muda o limite');
  }
  return parts.join(' · ');
}

/** O que o dia escolhido fez com o limite dos dias que faltam. */
function describeEffect(budget: DailyBudget, index: number): string {
  const day = budget.days[index];
  const status = statusOf(day, budget.today);
  if (budget.freeCents <= 0) {
    return `As contas do mês${budget.hasSavingsGoal ? ' e a economia' : ''} já usam toda a receita, por isso não há limite para o dia a dia.`;
  }
  if (status === 'future') {
    return 'Este limite ainda muda: ele acompanha o que você gastar até lá.';
  }
  const next = budget.days[index + 1];
  if (!next) {
    return 'Este é o último dia do mês.';
  }
  if (day.date === budget.today) {
    return `Se você não gastar mais nada hoje, o limite dos dias que faltam fica em ${formatBRL(next.limitCents)} por dia.`;
  }
  if (next.limitCents === 0) {
    return 'Depois deste dia, não sobrou limite para os dias que faltam.';
  }
  const change = next.limitCents < day.limitCents ? 'caiu para' : next.limitCents > day.limitCents ? 'subiu para' : 'continuou em';
  return `Depois deste dia, o limite dos dias que faltam ${change} ${formatBRL(next.limitCents)} por dia.`;
}

/** Um dia do calendário: o limite, o gasto, o efeito nos próximos e os lançamentos (ADR 0036). */
export default function DayPanel({ budget, selectedDate }: { budget: DailyBudget; selectedDate: string }) {
  const index = Math.max(0, budget.days.findIndex(day => day.date === selectedDate));
  const day = budget.days[index];
  const status = statusOf(day, budget.today);
  const difference = Math.abs(day.limitCents - day.spentCents);
  const over = status === 'over';
  const chip = status === 'future'
    ? { label: 'Por vir', tone: 'border-finno-line text-finno-muted' }
    : over
      ? { label: 'Passou', tone: 'border-finno-red/40 text-finno-red' }
      : { label: 'Dentro do limite', tone: 'border-finno-green/40 text-finno-green' };

  return (
    <section aria-labelledby="calendar-day-title" className="panel flex min-w-0 flex-[1_1_280px] flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold" id="calendar-day-title">{describeDate(day.date)}</h2>
        <span className={`shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] ${chip.tone}`}>{chip.label}</span>
      </div>
      <dl className="flex flex-col divide-y divide-finno-line-soft">
        <div className="flex justify-between gap-3 py-2">
          <dt className="text-finno-muted">Limite do dia</dt>
          <dd className="num font-medium">{formatBRL(day.limitCents)}</dd>
        </div>
        {status !== 'future' && (
          <>
            <div className="flex justify-between gap-3 py-2">
              <dt className="text-finno-muted">Gasto no dia</dt>
              <dd className="num font-medium">{formatBRL(day.spentCents)}</dd>
            </div>
            <div className="flex justify-between gap-3 py-2">
              <dt className="text-finno-muted">{over ? 'Passou' : 'Sobra'}</dt>
              <dd className={`num font-medium ${over ? 'text-finno-red' : 'text-finno-green'}`}>{formatBRL(difference)}</dd>
            </div>
          </>
        )}
      </dl>
      <p aria-live="polite" className="rounded-lg border border-finno-line bg-finno-field px-3 py-2.5 text-[13px] leading-normal">
        {describeEffect(budget, index)}
      </p>
      <h3 className="mt-1.5 text-[13px] font-semibold">Lançamentos do dia</h3>
      {day.entries.length === 0 ? (
        <p className="text-[13px] text-finno-muted">Nada neste dia.</p>
      ) : (
        <ul aria-label="Lançamentos do dia" className="flex flex-col divide-y divide-finno-line-soft">
          {day.entries.map((entry, position) => (
            <li className="flex justify-between gap-3 py-2" key={position}>
              <span className="min-w-0">
                <span className="block break-words font-medium">{entry.description}</span>
                <span className={`block text-xs ${entry.kind !== 'INCOME' && entry.kind !== 'DAILY' ? 'text-finno-blue' : 'text-finno-muted'}`}>{describeEntry(entry)}</span>
              </span>
              <span className={`num whitespace-nowrap ${isIncome(entry.kind) ? 'text-finno-green' : ''}`}>
                {formatBRL(isIncome(entry.kind) ? entry.amountCents : -entry.amountCents, { signed: true })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
