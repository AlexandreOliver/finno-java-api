import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ErrorNote, LoadingNote } from '../../../shared/components/Status';
import { nowLocalDateTime } from '../../../shared/lib/dateTime';
import { formatBRL, formatMonthLabel } from '../../../shared/lib/format';
import { errorMessage, useAsync } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import type { SaveTransactionInput, Transaction, TransactionType } from '../../finance/model';
import { monthRange, nextMonthOf, previousMonthOf } from '../../finance/summary';
import { fetchTransactions } from '../api/transactionsApi';
import TransactionForm from '../components/TransactionForm';
import TransactionsTable from '../components/TransactionsTable';

type TransactionsPageProps = {
  /** Data e hora local de agora; injetável para testes. */
  now?: string;
  timeZone?: string;
  /** Leva à tela de categorias. */
  onManageCategories?: () => void;
};

type TypeFilter = 'all' | TransactionType;

export const PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 300;

const typeOptions: { value: TypeFilter; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'ENTRADA', label: 'Receitas' },
  { value: 'SAIDA', label: 'Despesas' },
];

/** Espera o usuário parar de digitar antes de buscar. */
function useDebounced(value: string, delay: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/**
 * Filtros, paginação e totais são feitos pela API (ADR 0012): a tela só mostra a página
 * pedida e os totais do filtro inteiro. Abre no mês atual; o mês vira `from` e `to`.
 */
export default function TransactionsPage({ now, onManageCategories, timeZone }: TransactionsPageProps) {
  const { accounts, categories, version, createTransaction, updateTransaction, deleteTransaction } = useFinanceData();
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const currentMonth = (now ?? nowLocalDateTime()).slice(0, 7);
  /** Mês filtrado, como "2026-12"; `null` mostra todo o período. */
  const [month, setMonth] = useState<string | null>(currentMonth);
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const search = useDebounced(query.trim(), SEARCH_DELAY_MS);

  const result = useAsync(
    () => fetchTransactions({
      ...(month ? monthRange(month) : {}),
      type: typeFilter === 'all' ? undefined : typeFilter,
      accountId: accountId || undefined,
      categoryId: categoryId || undefined,
      q: search || undefined,
      page,
      size: PAGE_SIZE,
    }),
    [month, typeFilter, accountId, categoryId, search, page, version],
    'Não foi possível carregar as transações.',
  );
  const data = result.data;
  const hasFilters = Boolean(search || typeFilter !== 'all' || accountId || categoryId);
  const total = data?.totalElements ?? 0;

  // Uma exclusão pode esvaziar a última página: volta para a anterior.
  useEffect(() => {
    if (data && page > 0 && data.items.length === 0 && page >= data.totalPages) {
      setPage(Math.max(0, data.totalPages - 1));
    }
  }, [data, page]);

  function changeFilter(apply: () => void) {
    apply();
    setPage(0);
  }

  function clearFilters() {
    changeFilter(() => {
      setQuery('');
      setTypeFilter('all');
      setAccountId('');
      setCategoryId('');
    });
  }

  async function handleSubmit(input: SaveTransactionInput): Promise<string> {
    try {
      if (editing) {
        await updateTransaction(editing.id, input);
        setEditing(null);
        setNotice('Transação atualizada.');
      } else {
        await createTransaction(input);
        setNotice('');
      }
      setActionError('');
      return '';
    } catch (reason) {
      return errorMessage(reason, 'Não foi possível salvar a transação.');
    }
  }

  async function handleDelete(transaction: Transaction) {
    setDeletingId(transaction.id);
    setActionError('');
    try {
      await deleteTransaction(transaction.id);
      if (editing?.id === transaction.id) {
        setEditing(null);
      }
      setNotice(`"${transaction.description}" foi excluída.`);
    } catch (reason) {
      setNotice('');
      setActionError(errorMessage(reason, 'Não foi possível excluir a transação.'));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <h1 className="text-[22px] font-semibold">Transações</h1>
        {data && (
          <p aria-live="polite" className="num text-[13px] text-finno-muted">
            {total} {total === 1 ? 'transação' : 'transações'} · entradas{' '}
            <span className="text-finno-green">{formatBRL(data.revenueCents)}</span> · saídas{' '}
            <span className="text-finno-red">{formatBRL(data.expenseCents)}</span>
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-start gap-3.5">
        <section aria-label="Lista de transações" className="panel min-w-0 flex-[999_1_560px] p-3">
          <div className="flex flex-wrap gap-2 pb-3">
            <div aria-label="Período" className="flex items-center rounded-lg border border-finno-line bg-finno-field p-0.5" role="group">
              {month ? (
                <>
                  <button
                    aria-label="Mês anterior"
                    className="grid size-9 place-items-center rounded-md text-finno-muted hover:bg-finno-raised hover:text-finno-ink"
                    onClick={() => changeFilter(() => setMonth(previousMonthOf(month)))}
                    type="button"
                  >
                    <ChevronLeft aria-hidden="true" size={16} />
                  </button>
                  <span aria-live="polite" className="min-w-[9.5rem] whitespace-nowrap px-1 text-center text-[13px] font-semibold">{formatMonthLabel(month)}</span>
                  <button
                    aria-label="Próximo mês"
                    className="grid size-9 place-items-center rounded-md text-finno-muted hover:bg-finno-raised hover:text-finno-ink disabled:opacity-30 disabled:hover:bg-transparent"
                    disabled={month >= currentMonth}
                    onClick={() => changeFilter(() => setMonth(nextMonthOf(month)))}
                    type="button"
                  >
                    <ChevronRight aria-hidden="true" size={16} />
                  </button>
                  <button
                    className="h-9 whitespace-nowrap rounded-md px-2.5 text-[13px] text-finno-muted hover:text-finno-ink"
                    onClick={() => changeFilter(() => setMonth(null))}
                    type="button"
                  >
                    Todo o período
                  </button>
                </>
              ) : (
                <>
                  <span className="whitespace-nowrap px-2.5 text-[13px] font-semibold">Todo o período</span>
                  <button
                    className="h-9 whitespace-nowrap rounded-md px-2.5 text-[13px] text-finno-muted hover:text-finno-ink"
                    onClick={() => changeFilter(() => setMonth(currentMonth))}
                    type="button"
                  >
                    Filtrar por mês
                  </button>
                </>
              )}
            </div>
            <label className="min-w-0 flex-[1_1_220px]">
              <span className="sr-only">Buscar</span>
              <input
                className="field h-10"
                maxLength={200}
                onChange={event => changeFilter(() => setQuery(event.target.value))}
                placeholder="Buscar na descrição"
                type="search"
                value={query}
              />
            </label>
            <div aria-label="Tipo" className="flex rounded-lg border border-finno-line bg-finno-field p-0.5" role="group">
              {typeOptions.map(option => (
                <button
                  aria-pressed={typeFilter === option.value}
                  className={`h-9 rounded-md px-3 text-[13px] ${
                    typeFilter === option.value ? 'bg-finno-raised font-semibold text-finno-ink' : 'text-finno-muted hover:text-finno-ink'
                  }`}
                  key={option.value}
                  onClick={() => changeFilter(() => setTypeFilter(option.value))}
                  type="button"
                >
                  {option.label}
                </button>
              ))}
            </div>
            <label>
              <span className="sr-only">Filtrar por conta</span>
              <select
                className="field h-10 w-auto text-[13px]"
                onChange={event => changeFilter(() => setAccountId(event.target.value))}
                value={accountId}
              >
                <option value="">Todas as contas</option>
                {accounts.map(account => (
                  <option key={account.id} value={account.id}>{account.label}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Filtrar por categoria</span>
              <select
                className="field h-10 w-auto text-[13px]"
                onChange={event => changeFilter(() => setCategoryId(event.target.value))}
                value={categoryId}
              >
                <option value="">Todas as categorias</option>
                {categories.map(category => (
                  <option key={category.id} value={category.id}>{category.label}</option>
                ))}
              </select>
            </label>
            {hasFilters && (
              <button className="h-10 rounded-lg px-3 text-[13px] text-finno-muted hover:text-finno-ink" onClick={clearFilters} type="button">
                Limpar filtros
              </button>
            )}
          </div>

          {actionError && <div className="pb-2"><ErrorNote message={actionError} /></div>}
          <p aria-live="polite" className={notice ? 'pb-2 text-xs text-finno-green' : 'sr-only'}>{notice}</p>
          {result.error && <div className="pb-2"><ErrorNote message={result.error} onRetry={result.reload} /></div>}
          {!data && result.loading && <LoadingNote>Carregando transações...</LoadingNote>}

          {data && (
            <>
              <TransactionsTable
                busyId={deletingId}
                caption="Transações filtradas"
                categories={categories}
                editingId={editing?.id}
                emptyMessage={hasFilters ? 'Nenhuma transação com esses filtros.' : month ? `Nenhuma transação em ${formatMonthLabel(month).toLowerCase()}.` : 'Nenhuma transação registrada.'}
                onDelete={transaction => void handleDelete(transaction)}
                onEdit={transaction => {
                  setEditing(transaction);
                  setNotice('');
                }}
                transactions={data.items}
              />
              {data.totalPages > 1 && (
                <nav aria-label="Páginas" className="flex items-center justify-end gap-2 pt-3 text-[13px]">
                  <button
                    className="h-9 rounded-md border border-finno-line px-3 text-finno-muted hover:text-finno-ink disabled:opacity-40"
                    disabled={page === 0}
                    onClick={() => setPage(current => current - 1)}
                    type="button"
                  >
                    Anterior
                  </button>
                  <span className="num text-finno-muted">Página {page + 1} de {data.totalPages}</span>
                  <button
                    className="h-9 rounded-md border border-finno-line px-3 text-finno-muted hover:text-finno-ink disabled:opacity-40"
                    disabled={page + 1 >= data.totalPages}
                    onClick={() => setPage(current => current + 1)}
                    type="button"
                  >
                    Próxima
                  </button>
                </nav>
              )}
            </>
          )}
        </section>

        {accounts.length === 0 ? (
          <section className="panel flex-[1_1_300px] self-start text-sm text-finno-muted">
            Cadastre uma conta em <strong className="text-finno-ink">Contas</strong> para registrar transações.
          </section>
        ) : (
          <TransactionForm
            accounts={accounts}
            categories={categories}
            editing={editing}
            key={editing?.id ?? 'new'}
            now={now}
            onCancelEdit={() => setEditing(null)}
            onManageCategories={onManageCategories}
            onSubmit={handleSubmit}
            timeZone={timeZone}
          />
        )}
      </div>
    </>
  );
}
