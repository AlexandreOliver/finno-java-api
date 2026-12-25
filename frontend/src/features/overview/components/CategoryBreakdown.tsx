import { formatBRL } from '../../../shared/lib/format';

type Entry = { category: { id: string; label: string; color: string }; totalCents: number };

type CategoryBreakdownProps = {
  entries: Entry[];
  totalCents: number;
};

/** Quantas categorias aparecem uma a uma; as demais somam numa linha "Outros". */
export const TOP_CATEGORIES = 10;
const OTHERS_COLOR = '#8a9c94';

/** As maiores categorias e, se sobrarem, uma linha "Outros" com a soma das demais. */
export function topWithOthers(entries: Entry[], limit = TOP_CATEGORIES): (Entry & { count?: number })[] {
  const sorted = [...entries].sort((a, b) => b.totalCents - a.totalCents);
  if (sorted.length <= limit) {
    return sorted;
  }
  const rest = sorted.slice(limit);
  return [
    ...sorted.slice(0, limit),
    {
      category: { id: 'others', label: 'Outros', color: OTHERS_COLOR },
      totalCents: rest.reduce((sum, entry) => sum + entry.totalCents, 0),
      count: rest.length,
    },
  ];
}

/**
 * Resumo das despesas do mês por categoria, em barras: as 10 maiores e as demais somadas em
 * "Outros", para o card não crescer. A análise de cada categoria fica na tela Categorias.
 */
export default function CategoryBreakdown({ entries, totalCents }: CategoryBreakdownProps) {
  const rows = topWithOthers(entries);
  const largest = Math.max(1, ...rows.map(row => row.totalCents));
  return (
    <section className="panel flex-[1_1_320px]">
      <div className="mb-3 flex justify-between gap-2">
        <h2 className="text-sm font-semibold">Despesas por categoria</h2>
        <span className="num text-sm text-finno-muted">{formatBRL(totalCents)}</span>
      </div>
      {rows.length === 0 ? (
        <p className="text-finno-muted">Nenhuma despesa neste mês.</p>
      ) : (
        <ul aria-label="Despesas por categoria">
          {rows.map(({ category, totalCents: value, count }) => (
            <li className="grid grid-cols-[96px_minmax(0,1fr)_96px] items-center gap-2.5 py-1.5" key={category.id}>
              <span className="truncate text-[13px]" title={count ? `${count} categorias` : undefined}>
                {category.label}
                {count ? <span className="text-finno-muted"> ({count})</span> : null}
              </span>
              <span className="h-2 rounded bg-finno-raised">
                <span
                  className="block h-2 rounded"
                  style={{ width: `${(value / largest) * 100}%`, backgroundColor: category.color }}
                />
              </span>
              <span className="num text-right text-xs">{formatBRL(value)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
