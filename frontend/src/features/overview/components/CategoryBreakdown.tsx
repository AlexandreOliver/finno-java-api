import { formatBRL } from '../../../shared/lib/format';
import type { Category } from '../../finance/model';

type CategoryBreakdownProps = {
  entries: { category: Category; totalCents: number }[];
  totalCents: number;
};

export default function CategoryBreakdown({ entries, totalCents }: CategoryBreakdownProps) {
  const largest = entries[0]?.totalCents ?? 0;
  return (
    <section className="panel flex-[1_1_320px]">
      <div className="mb-3 flex justify-between gap-2">
        <h2 className="text-sm font-semibold">Despesas por categoria</h2>
        <span className="num text-sm text-finno-muted">{formatBRL(totalCents)}</span>
      </div>
      {entries.length === 0 ? (
        <p className="text-finno-muted">Nenhuma despesa neste mês.</p>
      ) : (
        <ul>
          {entries.map(({ category, totalCents: value }) => (
            <li className="grid grid-cols-[96px_minmax(0,1fr)_96px] items-center gap-2.5 py-1.5" key={category.id}>
              <span className="truncate text-[13px]">{category.label}</span>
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
