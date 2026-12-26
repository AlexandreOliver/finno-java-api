import { formatBRL } from '../../../shared/lib/format';
import { describeDate, leadingBlanks, statusOf, type CalendarDay, type DailyBudget } from '../model/dailyBudget';

const WEEK = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

const decimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const cents = (value: number) => decimal.format(value / 100);
const reais = (value: number) => integer.format(Math.round(value / 100));
/** O limite é arredondado para baixo, para não sugerir mais do que há. */
const limitReais = (value: number) => integer.format(Math.floor(value / 100));

/** No computador, o valor com centavos; no celular, em reais inteiros, para caber na casa do dia. */
function Amount({ full, short }: { full: string; short: string }) {
  return (
    <>
      <span className="hidden sm:inline">{full}</span>
      <span className="sm:hidden">{short}</span>
    </>
  );
}

function describe(day: CalendarDay, today: string): string {
  const status = statusOf(day, today);
  return [
    describeDate(day.date),
    day.date === today ? 'hoje' : '',
    status === 'future' ? '' : `gasto ${formatBRL(day.spentCents)}`,
    `limite ${formatBRL(day.limitCents)}`,
    status === 'over' ? 'passou do limite' : '',
    day.committedCents > 0 ? `contas separadas ${formatBRL(day.committedCents)}` : '',
  ].filter(Boolean).join(', ');
}

type MonthGridProps = {
  budget: DailyBudget;
  selectedDate: string;
  onSelect: (date: string) => void;
};

/** Os dias do mês: o gasto e o limite dos que já passaram, e o limite dos que faltam (ADR 0036). */
export default function MonthGrid({ budget, selectedDate, onSelect }: MonthGridProps) {
  return (
    <section aria-label="Dias do mês" className="panel flex min-w-0 flex-[999_1_560px] flex-col gap-2 p-2.5 sm:p-4">
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {WEEK.map(label => (
          <span aria-hidden="true" className="pb-1 text-center text-xs text-finno-muted" key={label}>{label}</span>
        ))}
        {Array.from({ length: leadingBlanks(budget.month) }, (_, index) => <span aria-hidden="true" key={`blank-${index}`} />)}
        {budget.days.map(day => {
          const status = statusOf(day, budget.today);
          const over = status === 'over';
          const selected = day.date === selectedDate;
          const tone = status === 'future' ? 'text-finno-muted' : over ? 'text-finno-red' : 'text-finno-green';
          const used = day.limitCents > 0 ? Math.min(100, (day.spentCents / day.limitCents) * 100) : day.spentCents > 0 ? 100 : 0;
          return (
            <button
              aria-label={describe(day, budget.today)}
              aria-pressed={selected}
              className={`flex h-[76px] min-w-0 flex-col gap-0.5 overflow-hidden rounded-lg border px-1 py-1 text-left sm:h-[92px] sm:px-2 sm:py-1.5 ${
                over ? 'bg-finno-red/10' : status === 'future' ? 'bg-finno-panel' : 'bg-finno-field'
              } ${selected ? 'border-finno-ink ring-1 ring-finno-ink' : over ? 'border-finno-red/35 hover:border-finno-red/70' : 'border-finno-line hover:border-finno-muted/60'}`}
              key={day.date}
              onClick={() => onSelect(day.date)}
              type="button"
            >
              <span className="flex h-[18px] items-center justify-between gap-1 text-xs">
                <span className={day.date === budget.today ? 'font-bold text-finno-yellow' : status === 'future' ? 'text-finno-muted' : 'font-medium'}>
                  {Number(day.date.slice(8))}
                </span>
                {day.committedCents > 0 && (
                  <span className="flex min-w-0 items-center gap-1 text-[11px] text-finno-blue">
                    <span className="size-1.5 shrink-0 rounded-full bg-finno-blue" />
                    <span className="hidden truncate sm:inline">{reais(day.committedCents)}</span>
                  </span>
                )}
              </span>
              <span className={`num mt-auto whitespace-nowrap text-[13px] font-semibold sm:text-[15px] ${tone}`}>
                {status === 'future'
                  ? <Amount full={cents(day.limitCents)} short={limitReais(day.limitCents)} />
                  : <Amount full={cents(day.spentCents)} short={reais(day.spentCents)} />}
              </span>
              <span className="num whitespace-nowrap text-[10px] text-finno-muted sm:text-[11px]">
                {status === 'future'
                  ? <Amount full="limite" short="máx." />
                  : <Amount full={`de ${cents(day.limitCents)}`} short={`${day.limitCents < 100000 ? 'de ' : ''}${limitReais(day.limitCents)}`} />}
              </span>
              <span className={`mt-0.5 block h-1 shrink-0 overflow-hidden rounded-sm ${status === 'future' ? '' : 'bg-finno-raised'}`}>
                {status !== 'future' && <span className={`block h-1 ${over ? 'bg-finno-red' : 'bg-finno-green'}`} style={{ width: `${used}%` }} />}
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-finno-muted">
        <span className="flex items-center gap-1.5"><span className="h-1 w-3.5 rounded-sm bg-finno-green" />Dentro do limite</span>
        <span className="flex items-center gap-1.5"><span className="h-1 w-3.5 rounded-sm bg-finno-red" />Passou do limite</span>
        <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-finno-blue" />Conta planejada ou parcela</span>
      </div>
    </section>
  );
}
