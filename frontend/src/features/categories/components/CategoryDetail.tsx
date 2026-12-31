import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ErrorNote, LoadingNote } from '../../../shared/components/Status';
import { formatBRL, formatShortMonth } from '../../../shared/lib/format';
import type { Category, TransactionType } from '../../finance/model';
import GoalRingList from '../../goals/components/GoalRingList';
import type { GoalProgress } from '../../goals/model/goal';
import { netAmountCents, type Movement } from '../../movements/model/movement';
import {
  averageBefore,
  changeText,
  changeTone,
  elapsedMonths,
  indexOf,
  previousYearTotal,
  yearTotal,
  type Average,
  type CategoryStatistics,
  type PeriodMode,
  type RankingRow,
} from '../model/categoryStatistics';
import { toneClass } from './CategoryRanking';

type CategoryDetailProps = {
  category: Category;
  row: RankingRow;
  stats: CategoryStatistics;
  type: TransactionType;
  mode: PeriodMode;
  month: string;
  /** Período escrito por extenso, como "dez/2026" ou "2026". */
  periodLabel: string;
  goal: GoalProgress | null;
  transactions: { data: Movement[] | null; loading: boolean; error: string; reload: () => void };
  onSeeTransactions: () => void;
  onDelete: (category: Category) => Promise<boolean>;
  onEssentialChange: (category: Category, essential: boolean) => Promise<void>;
};

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const CHART_HEIGHT = 140;

/**
 * A categoria escolhida (ADR 0031): colunas mês a mês do ano com a linha da média, os números
 * do período, a meta do mês (se houver) e os maiores lançamentos. As do usuário podem ser
 * excluídas enquanto nada as usar.
 */
export default function CategoryDetail({
  category, row, stats, type, mode, month, periodLabel, goal, transactions, onSeeTransactions, onDelete, onEssentialChange,
}: CategoryDetailProps) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [marking, setMarking] = useState(false);
  const series = row.series;
  const year = series.slice(12, 24);
  const reference = mode === 'MONTH' ? indexOf(stats, month) : Math.min(24, indexOf(stats, stats.currentMonth));
  const average6 = averageBefore(stats, series, reference, 6);
  const average12 = averageBefore(stats, series, reference, 12);
  const elapsed = elapsedMonths(stats);
  const lineCents = mode === 'MONTH' ? average6?.cents ?? null : elapsed > 0 ? Math.round(yearTotal(series) / elapsed) : null;
  const max = Math.max(1, ...year, lineCents ?? 0);
  const selectedIndex = mode === 'MONTH' ? indexOf(stats, month) - 12 : -1;
  const total = yearTotal(series);
  const previous = previousYearTotal(series);
  const yearChange = changeText(total, previous);

  const kpis: { label: string; value: string; note?: string; tone?: keyof typeof toneClass }[] = [
    { label: mode === 'MONTH' ? `Em ${periodLabel}` : `Média mensal em ${stats.year}`, value: formatBRL(mode === 'MONTH' ? row.valueCents : lineCents ?? 0) },
    { label: 'Média de 6 meses', value: average6 ? formatBRL(average6.cents) : '—', note: partial(average6, 6) },
    { label: 'Média de 12 meses', value: average12 ? formatBRL(average12.cents) : '—', note: partial(average12, 12) },
    { label: `Total em ${stats.year}`, value: formatBRL(total) },
    { label: `Em ${stats.year - 1}`, value: formatBRL(previous) },
    { label: `Contra ${stats.year - 1}`, value: yearChange ?? '—', tone: changeTone(type, total, previous) },
  ];
  const top = (transactions.data ?? []).filter(movement => netAmountCents(movement) > 0).sort((a, b) => netAmountCents(b) - netAmountCents(a)).slice(0, 5);

  async function confirmDelete() {
    setBusy(true);
    const deleted = await onDelete(category);
    setBusy(false);
    if (!deleted) {
      setConfirming(false);
    }
  }

  async function changeEssential(essential: boolean) {
    setMarking(true);
    await onEssentialChange(category, essential);
    setMarking(false);
  }

  return (
    <section aria-labelledby="category-detail-title" className="panel flex min-w-0 flex-[1_1_420px] flex-col gap-4">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <span aria-hidden="true" className="mt-1.5 size-3 shrink-0 rounded-full" style={{ backgroundColor: category.color }} />
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-lg font-semibold" id="category-detail-title">{category.label}</h2>
          {category.description && <p className="text-xs text-finno-muted">{category.description}</p>}
        </div>
        {!category.custom ? (
          <span className="shrink-0 rounded-full border border-finno-line px-2 py-0.5 text-[11px] text-finno-muted">Padrão</span>
        ) : confirming ? (
          <span className="inline-flex shrink-0 items-center gap-1">
            <button
              aria-label={`Confirmar exclusão de ${category.label}`}
              className="h-9 rounded-md bg-finno-red/15 px-2.5 text-xs font-semibold text-finno-red hover:bg-finno-red/25 disabled:opacity-60"
              disabled={busy}
              onClick={() => void confirmDelete()}
              type="button"
            >
              Excluir
            </button>
            <button className="h-9 rounded-md px-2 text-xs text-finno-muted hover:text-finno-ink" onClick={() => setConfirming(false)} type="button">
              Cancelar
            </button>
          </span>
        ) : (
          <button
            aria-label={`Excluir ${category.label}`}
            className="grid size-9 shrink-0 place-items-center rounded-md text-finno-muted hover:bg-finno-raised hover:text-finno-ink"
            onClick={() => setConfirming(true)}
            title="Só categorias sem lançamentos, planejados ou metas podem ser excluídas"
            type="button"
          >
            <Trash2 aria-hidden="true" size={15} />
          </button>
        )}
      </div>

      {type === 'SAIDA' && (
        <div className="flex flex-col gap-1 rounded-lg border border-finno-line bg-finno-field px-3 py-2.5">
          <label className="flex items-center gap-2.5 text-[13px] text-finno-ink">
            <input
              checked={category.essential}
              className="size-4 accent-[var(--color-finno-green)]"
              disabled={marking}
              name="essential"
              onChange={event => void changeEssential(event.target.checked)}
              type="checkbox"
            />
            Essencial
          </label>
          <p className="text-[11px] text-finno-muted">Entra no custo mínimo mensal, na Análise financeira.</p>
        </div>
      )}

      <div>
        <div className="mb-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-finno-muted">
          <span>Mês a mês, {stats.year}</span>
          {lineCents !== null && (
            <span>
              <span aria-hidden="true">┄ </span>
              {mode === 'MONTH' ? 'média dos 6 meses anteriores' : 'média mensal do ano'}: {formatBRL(lineCents)}
            </span>
          )}
        </div>
        <div
          aria-label={`${category.label} mês a mês em ${stats.year}: ${year.map((value, index) => `${MONTHS[index]} ${formatBRL(value)}`).join(', ')}`}
          className="relative flex items-end gap-1 border-b border-finno-line sm:gap-1.5"
          role="img"
          style={{ height: CHART_HEIGHT }}
        >
          {year.map((value, index) => (
            <div
              className="flex-1 rounded-t-[3px]"
              key={MONTHS[index]}
              style={{
                height: `${(value / max) * 100}%`,
                backgroundColor: category.color,
                opacity: selectedIndex === -1 || selectedIndex === index ? 1 : 0.4,
              }}
            />
          ))}
          {lineCents !== null && lineCents > 0 && (
            <div className="absolute inset-x-0 border-t border-dashed border-finno-ink/60" style={{ bottom: `${(lineCents / max) * 100}%` }} />
          )}
        </div>
        <div aria-hidden="true" className="mt-1 flex gap-1 sm:gap-1.5">
          {MONTHS.map((name, index) => (
            <span className={`flex-1 text-center text-[10px] ${selectedIndex === index ? 'font-semibold text-finno-ink' : 'text-finno-muted'}`} key={name}>
              {name}
            </span>
          ))}
        </div>
      </div>

      <dl aria-label="Números da categoria" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {kpis.map(kpi => (
          <div className="min-w-0 rounded-lg border border-finno-line bg-finno-field px-3 py-2" key={kpi.label}>
            <dt className="text-[11px] text-finno-muted">{kpi.label}</dt>
            <dd className={`num mt-0.5 text-[15px] font-semibold ${kpi.tone ? toneClass[kpi.tone] : ''}`}>{kpi.value}</dd>
            {kpi.note && <dd className="text-[10px] text-finno-muted">{kpi.note}</dd>}
          </div>
        ))}
      </dl>

      {goal && <GoalRingList goals={[goal]} label="Meta da categoria" />}

      <div>
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[13px] font-semibold">Maiores lançamentos em {periodLabel}</h3>
          <button className="text-xs font-semibold text-finno-green hover:underline" onClick={onSeeTransactions} type="button">
            Ver em Transações
          </button>
        </div>
        {transactions.error && <ErrorNote message={transactions.error} onRetry={transactions.reload} />}
        {!transactions.data && transactions.loading && <LoadingNote>Carregando os lançamentos...</LoadingNote>}
        {transactions.data && (top.length === 0 ? (
          <p className="text-xs text-finno-muted">Nenhum lançamento nesta categoria em {periodLabel}.</p>
        ) : (
          <ul aria-label="Maiores lançamentos" className="flex flex-col divide-y divide-finno-line-soft">
            {top.map(movement => (
              <li className="flex items-center gap-3 py-2" key={`${movement.id}-${movement.occurredAt}`}>
                <span className="num w-12 shrink-0 text-xs text-finno-muted">
                  {movement.occurredAt.slice(8, 10)}/{movement.occurredAt.slice(5, 7)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px]">
                    {movement.description}
                    {movement.installment && (
                      <span className="text-finno-muted"> {movement.installment.number}/{movement.installment.count}</span>
                    )}
                  </span>
                  <span className="block truncate text-[11px] text-finno-muted">{movement.accountLabel}</span>
                </span>
                <span className="num shrink-0 text-[13px]">{formatBRL(netAmountCents(movement))}</span>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </section>
  );
}

/** "só 2 meses completos" quando a média tem menos meses que o pedido. */
function partial(average: Average, span: number): string | undefined {
  if (!average || average.months >= span) {
    return undefined;
  }
  return `só ${average.months} ${average.months === 1 ? 'mês completo' : 'meses completos'}`;
}

/** "dez/2026" num mês, "2026" num ano. */
export function periodName(mode: PeriodMode, month: string): string {
  return mode === 'MONTH' ? `${formatShortMonth(month)}/${month.slice(0, 4)}` : month.slice(0, 4);
}
