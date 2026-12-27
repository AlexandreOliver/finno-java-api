import { formatBRL } from '../../../shared/lib/format';
import type { TransactionType } from '../../finance/model';
import { changeText, changeTone, type PeriodMode, type RankingRow } from '../model/categoryStatistics';

type CategoryRankingProps = {
  rows: RankingRow[];
  type: TransactionType;
  mode: PeriodMode;
  /** Total do período, para a fatia de cada categoria. */
  totalCents: number;
  /** Meses do ano que entram na média mensal, no modo ano. */
  elapsedMonths: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
};

export const toneClass = { bad: 'text-finno-red', good: 'text-finno-green', neutral: 'text-finno-muted' } as const;

/**
 * Ranking das categorias no período (ADR 0031): uma barra com o valor e um traço na base de
 * comparação, que é a média dos 6 meses anteriores (mês) ou o total do ano anterior (ano).
 */
export default function CategoryRanking({ rows, type, mode, totalCents, elapsedMonths, selectedId, onSelect }: CategoryRankingProps) {
  const scale = Math.max(1, ...rows.map(row => Math.max(row.valueCents, row.baselineCents ?? 0)));
  const noun = type === 'SAIDA' ? 'Despesas' : 'Receitas';
  return (
    <section aria-labelledby="ranking-title" className="panel flex min-w-0 flex-[1_1_380px] flex-col gap-2 px-2 pb-2">
      <div className="flex flex-wrap items-baseline gap-x-2.5 px-2">
        <h2 className="text-sm font-semibold" id="ranking-title">{noun} por categoria</h2>
        <span className="text-xs text-finno-muted">
          {mode === 'MONTH' ? 'o traço é a média dos 6 meses anteriores' : 'o traço é o total do ano anterior'}
        </span>
      </div>
      {rows.length === 0 ? (
        <p className="px-2 text-finno-muted">Nenhuma categoria de {noun.toLowerCase()}.</p>
      ) : (
        <ul aria-label={`Categorias de ${noun.toLowerCase()}`} className="flex flex-col">
          {rows.map(row => {
            const change = changeText(row.valueCents, row.baselineCents);
            const share = totalCents > 0 ? Math.round((row.valueCents / totalCents) * 100) : 0;
            const selected = row.id === selectedId;
            const note = mode === 'MONTH'
              ? `${row.baselineCents === null ? 'sem média ainda' : `média ${formatBRL(row.baselineCents)}`} · ${share}% do mês`
              : `${elapsedMonths > 0 ? `${formatBRL(Math.round(row.valueCents / elapsedMonths))}/mês · ` : ''}${share}% do ano · ano anterior ${formatBRL(row.baselineCents ?? 0)}`;
            return (
              <li key={row.id}>
                <button
                  aria-pressed={selected}
                  className={`flex w-full flex-col gap-1.5 rounded-lg px-2 py-2 text-left ${selected ? 'bg-finno-raised' : 'hover:bg-finno-raised/60'}`}
                  onClick={() => onSelect(row.id)}
                  type="button"
                >
                  <span className="flex w-full items-baseline gap-2">
                    <span aria-hidden="true" className="size-2 shrink-0 self-center rounded-full" style={{ backgroundColor: row.color }} />
                    <span className="min-w-0 flex-1 truncate font-medium">{row.label}</span>
                    <span className="num text-[13px] font-semibold">{formatBRL(row.valueCents)}</span>
                    <span className={`num w-12 shrink-0 text-right text-[11px] ${toneClass[changeTone(type, row.valueCents, row.baselineCents)]}`}>
                      {change ?? '—'}
                    </span>
                  </span>
                  <span aria-hidden="true" className="relative block h-2 w-full rounded bg-finno-field">
                    <span
                      className="absolute inset-y-0 left-0 rounded"
                      style={{ width: `${(row.valueCents / scale) * 100}%`, backgroundColor: row.color }}
                    />
                    {row.baselineCents !== null && row.baselineCents > 0 && (
                      <span className="absolute -inset-y-[3px] w-0.5 bg-finno-ink/75" style={{ left: `${(row.baselineCents / scale) * 100}%` }} />
                    )}
                  </span>
                  <span className="text-[11px] text-finno-muted">{note}{row.essential && ' · essencial'}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
