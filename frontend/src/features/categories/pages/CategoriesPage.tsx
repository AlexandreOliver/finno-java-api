import { useCallback, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import MonthNavigator from '../../../shared/components/MonthNavigator';
import SidePanel from '../../../shared/components/SidePanel';
import { ErrorNote, LoadingNote } from '../../../shared/components/Status';
import { browserTimeZone, nowLocalDateTime } from '../../../shared/lib/dateTime';
import { formatBRL } from '../../../shared/lib/format';
import { errorMessage, useAsync } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import type { Category, CreateCategoryInput, TransactionType } from '../../finance/model';
import { monthRange } from '../../finance/summary';
import { fetchGoalProgress } from '../../goals/api/goalsApi';
import { fetchMovements } from '../../movements/api/movementsApi';
import type { MovementType } from '../../movements/model/movement';
import { fetchCategoryStatistics } from '../api/categoriesApi';
import CategoryDetail, { periodName } from '../components/CategoryDetail';
import CategoryForm from '../components/CategoryForm';
import CategoryRanking, { toneClass } from '../components/CategoryRanking';
import { buildRanking, changeText, changeTone, elapsedMonths, type PeriodMode } from '../model/categoryStatistics';

/** Filtros com que a tela de transações abre a partir de uma categoria. */
export type CategoryTransactionsFilters = { month: string | null; categoryId: string; type: MovementType };

type CategoriesPageProps = {
  /** Data e hora local de agora; injetável para testes. */
  now?: string;
  timeZone?: string;
  /** Abre a tela de transações filtrada pela categoria e pelo período. */
  onSeeTransactions?: (filters: CategoryTransactionsFilters) => void;
};

/**
 * Categorias (ADRs 0008 e 0031): o ranking das despesas ou receitas por categoria no mês ou no ano,
 * comparado com a média, e à direita (no celular, abaixo) a categoria escolhida. Criar abre o
 * painel lateral; excluir fica na categoria, só nas do usuário.
 */
export default function CategoriesPage({ now, timeZone = browserTimeZone(), onSeeTransactions }: CategoriesPageProps) {
  const { categories, createCategory, deleteCategory, setCategoryEssential, version } = useFinanceData();
  const currentMonth = (now ?? nowLocalDateTime()).slice(0, 7);
  const [type, setType] = useState<TransactionType>('SAIDA');
  const [mode, setMode] = useState<PeriodMode>('MONTH');
  const [month, setMonth] = useState(currentMonth);
  const [picked, setPicked] = useState<Partial<Record<TransactionType, string>>>({});
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const year = Number(month.slice(0, 4));

  const stats = useAsync(
    () => fetchCategoryStatistics(year, type, timeZone),
    [year, type, timeZone, version],
    'Não foi possível carregar os números das categorias.',
  );
  const ofType = useMemo(() => categories.filter(category => category.appliesTo === type), [categories, type]);
  const rows = useMemo(
    () => (stats.data && stats.data.type === type && stats.data.year === year ? buildRanking(stats.data, ofType, mode, month) : []),
    [stats.data, ofType, mode, month, type, year],
  );
  const selectedId = rows.some(row => row.id === picked[type]) ? picked[type]! : rows[0]?.id ?? null;
  const selectedRow = rows.find(row => row.id === selectedId) ?? null;
  const selectedCategory = ofType.find(category => category.id === selectedId) ?? null;

  const range = mode === 'MONTH' ? monthRange(month) : { from: `${year}-01-01`, to: `${year}-12-31` };
  const transactions = useAsync(
    () => (selectedId
      ? fetchMovements({ ...range, type, categoryId: selectedId, size: 100 }).then(page => page.items)
      : Promise.resolve([])),
    [selectedId, range.from, range.to, type, version],
    'Não foi possível carregar os lançamentos.',
  );
  const goals = useAsync(
    () => (mode === 'MONTH' ? fetchGoalProgress(month, timeZone) : Promise.resolve([])),
    [mode, month, timeZone, version],
    'Não foi possível carregar as metas.',
  );
  const goal = mode === 'MONTH'
    ? (goals.data ?? []).find(item => item.type === type && item.categoryId === selectedId && item.period === 'MONTHLY') ?? null
    : null;

  const total = rows.reduce((sum, row) => sum + row.valueCents, 0);
  const withBaseline = rows.filter(row => row.baselineCents !== null);
  const baseline = withBaseline.length === 0 ? null : withBaseline.reduce((sum, row) => sum + (row.baselineCents ?? 0), 0);
  const label = periodName(mode, month);

  const handleCreate = useCallback(async (input: CreateCategoryInput): Promise<string> => {
    try {
      await createCategory(input);
      setCreating(false);
      setActionError('');
      setNotice(`Categoria "${input.label}" criada.`);
      return '';
    } catch (reason) {
      return errorMessage(reason, 'Não foi possível criar a categoria.');
    }
  }, [createCategory]);

  async function handleDelete(category: Category): Promise<boolean> {
    try {
      await deleteCategory(category.id);
      setActionError('');
      setNotice(`"${category.label}" foi excluída.`);
      return true;
    } catch (reason) {
      setNotice('');
      setActionError(errorMessage(reason, 'Não foi possível excluir a categoria.'));
      return false;
    }
  }

  async function handleEssential(category: Category, essential: boolean): Promise<void> {
    try {
      await setCategoryEssential(category.id, essential);
      setActionError('');
      setNotice(essential ? `"${category.label}" agora é essencial.` : `"${category.label}" não é mais essencial.`);
    } catch (reason) {
      setNotice('');
      setActionError(errorMessage(reason, 'Não foi possível mudar a categoria.'));
    }
  }

  const toggle = 'flex gap-1 rounded-lg border border-finno-line bg-finno-field p-1';
  const option = (active: boolean, activeClass = 'bg-finno-raised text-finno-ink') =>
    `h-9 rounded-md px-3.5 text-[13px] font-semibold ${active ? activeClass : 'text-finno-muted hover:text-finno-ink'}`;
  const arrow = 'grid size-9 shrink-0 place-items-center rounded-md text-finno-muted hover:bg-finno-raised hover:text-finno-ink';

  return (
    <>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">Categorias</h1>
          <p className="mt-0.5 text-xs text-finno-muted">Quanto vai para cada categoria, comparado com a média dela.</p>
        </div>
        <button
          className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-finno-green px-3.5 text-sm font-bold text-finno-green-ink hover:brightness-110"
          onClick={() => setCreating(true)}
          type="button"
        >
          <Plus aria-hidden="true" size={16} /> Nova categoria
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div aria-label="Tipo" className={toggle} role="group">
          <button aria-pressed={type === 'SAIDA'} className={option(type === 'SAIDA', 'bg-[#3a1f1c] text-finno-red')} onClick={() => setType('SAIDA')} type="button">
            Despesas
          </button>
          <button aria-pressed={type === 'ENTRADA'} className={option(type === 'ENTRADA', 'bg-[#16362a] text-finno-green')} onClick={() => setType('ENTRADA')} type="button">
            Receitas
          </button>
        </div>
        <div aria-label="Período" className={toggle} role="group">
          <button aria-pressed={mode === 'MONTH'} className={option(mode === 'MONTH')} onClick={() => setMode('MONTH')} type="button">Mês</button>
          <button aria-pressed={mode === 'YEAR'} className={option(mode === 'YEAR')} onClick={() => setMode('YEAR')} type="button">Ano</button>
        </div>
        <div className="ml-auto flex items-center">
          {mode === 'MONTH' ? (
            <MonthNavigator labelClassName="text-sm font-semibold" month={month} onChange={setMonth} />
          ) : (
            <>
              <button aria-label="Ano anterior" className={arrow} onClick={() => setMonth(`${year - 1}${month.slice(4)}`)} type="button">
                <ChevronLeft aria-hidden="true" size={16} />
              </button>
              <span aria-live="polite" className="px-1 text-center text-sm font-semibold sm:min-w-[9.5rem]">{year}</span>
              <button aria-label="Próximo ano" className={arrow} onClick={() => setMonth(`${year + 1}${month.slice(4)}`)} type="button">
                <ChevronRight aria-hidden="true" size={16} />
              </button>
            </>
          )}
        </div>
      </div>

      {actionError && <ErrorNote message={actionError} />}
      <p aria-live="polite" className={notice ? 'text-xs text-finno-green' : 'sr-only'}>{notice}</p>

      {stats.error && <ErrorNote message={stats.error} onRetry={stats.reload} />}
      {!stats.data && stats.loading && <LoadingNote>Calculando as categorias...</LoadingNote>}
      {stats.data && (
        <>
          <section aria-label="Resumo do período" className="panel flex flex-wrap items-end gap-x-7 gap-y-2">
            <div>
              <p className="text-xs text-finno-muted">{type === 'SAIDA' ? 'Gasto' : 'Receita'} {mode === 'MONTH' ? 'no mês' : 'no ano'}</p>
              <p className="num text-lg font-semibold">{formatBRL(total)}</p>
            </div>
            <div>
              <p className="text-xs text-finno-muted">{mode === 'MONTH' ? 'Média dos 6 meses anteriores' : `Em ${year - 1}`}</p>
              <p className="num text-lg font-semibold">{baseline === null ? '—' : formatBRL(baseline)}</p>
            </div>
            <div>
              <p className="text-xs text-finno-muted">Diferença</p>
              <p className={`num text-lg font-semibold ${toneClass[changeTone(type, total, baseline)]}`}>{changeText(total, baseline) ?? '—'}</p>
            </div>
            <p className="max-w-xs text-[11px] text-finno-muted sm:ml-auto">
              Médias dos meses completos, só com o que já foi lançado. Cada parcela conta no mês dela.
            </p>
          </section>

          <div className="flex flex-wrap items-start gap-3.5">
            <CategoryRanking
              elapsedMonths={elapsedMonths(stats.data)}
              mode={mode}
              onSelect={id => setPicked(current => ({ ...current, [type]: id }))}
              rows={rows}
              selectedId={selectedId}
              totalCents={total}
              type={type}
            />
            {selectedCategory && selectedRow && (
              <CategoryDetail
                category={selectedCategory}
                goal={goal}
                key={selectedCategory.id}
                mode={mode}
                month={month}
                onDelete={handleDelete}
                onEssentialChange={handleEssential}
                onSeeTransactions={() => onSeeTransactions?.({ month: mode === 'MONTH' ? month : null, categoryId: selectedCategory.id, type })}
                periodLabel={label}
                row={selectedRow}
                stats={stats.data}
                transactions={transactions}
                type={type}
              />
            )}
          </div>
        </>
      )}

      {creating && (
        <SidePanel onClose={() => setCreating(false)} title="Nova categoria">
          <CategoryForm initialType={type} onCancel={() => setCreating(false)} onCreate={handleCreate} />
        </SidePanel>
      )}
    </>
  );
}
