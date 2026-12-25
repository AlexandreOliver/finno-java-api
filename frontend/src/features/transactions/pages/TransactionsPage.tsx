import { useEffect, useState } from 'react';
import { ArrowLeftRight, Plus } from 'lucide-react';
import MonthNavigator from '../../../shared/components/MonthNavigator';
import SidePanel from '../../../shared/components/SidePanel';
import { ErrorNote, LoadingNote } from '../../../shared/components/Status';
import { browserTimeZone, nowLocalDateTime } from '../../../shared/lib/dateTime';
import { formatBRL, formatMonthLabel } from '../../../shared/lib/format';
import { errorMessage, useAsync } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import type { SaveTransactionInput, SaveTransferInput, Transaction } from '../../finance/model';
import { monthRange } from '../../finance/summary';
import { fetchMovements } from '../../movements/api/movementsApi';
import MovementsTable from '../../movements/components/MovementsTable';
import type { Movement, MovementType } from '../../movements/model/movement';
import TransferForm from '../../transfers/components/TransferForm';
import TransactionForm from '../components/TransactionForm';

type TransactionsPageProps = {
  /** Data e hora local de agora; injetável para testes. */
  now?: string;
  timeZone?: string;
  /** Leva à tela de categorias. */
  onManageCategories?: () => void;
  /** Filtros com que a tela abre; sem mês, abre no atual. */
  /** `month` nulo abre todo o período; ausente, o mês atual. */
  initialFilters?: { month?: string | null; accountId?: string; categoryId?: string; type?: MovementType };
};

type TypeFilter = 'all' | MovementType;
type Panel = { kind: 'transaction'; editing: Transaction | null } | { kind: 'transfer' };

export const PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 300;

const typeOptions: { value: TypeFilter; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'ENTRADA', label: 'Receitas' },
  { value: 'SAIDA', label: 'Despesas' },
  { value: 'TRANSFERENCIA', label: 'Transferências' },
];

/** Valor com sinal; zero fica sem sinal. */
function signedTotal(cents: number): string {
  return cents === 0 ? formatBRL(0) : formatBRL(cents, { signed: true });
}

/**
 * O formulário de transação edita no formato de `/transactions`. Uma parcela abre a compra inteira:
 * valor total, data da compra e número de parcelas (ADR 0025).
 */
function toTransaction(movement: Movement): Transaction {
  const installment = movement.installment;
  return {
    id: movement.id,
    description: movement.description ?? '',
    type: movement.type === 'ENTRADA' ? 'ENTRADA' : 'SAIDA',
    amountCents: installment?.totalAmountCents ?? movement.amountCents,
    paidAt: installment?.purchasedAt ?? movement.occurredAt,
    timeZone: movement.timeZone,
    accountId: movement.accountId ?? '',
    accountLabel: movement.accountLabel ?? '',
    accountType: movement.accountType ?? 'BANK',
    categoryId: movement.categoryId ?? '',
    categoryLabel: movement.categoryLabel ?? '',
    installments: installment?.count ?? 1,
  };
}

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
 * Receitas, despesas e transferências na mesma lista, de `GET /api/v1/movements` (ADRs 0021 e
 * 0022). Filtros, paginação e totais são feitos pela API (ADR 0012): a tela só mostra a página
 * pedida e os totais do filtro inteiro. Abre no mês atual; o mês vira `from` e `to`. Os
 * formulários abrem no painel lateral.
 */
export default function TransactionsPage({ now, onManageCategories, timeZone = browserTimeZone(), initialFilters }: TransactionsPageProps) {
  const { accounts, categories, version, createTransaction, updateTransaction, deleteTransaction, createTransfer, deleteTransfer } = useFinanceData();
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>(initialFilters?.type ?? 'all');
  const [accountId, setAccountId] = useState(initialFilters?.accountId ?? '');
  const [categoryId, setCategoryId] = useState(initialFilters?.categoryId ?? '');
  const currentMonth = (now ?? nowLocalDateTime()).slice(0, 7);
  /** Mês filtrado, como "2026-12"; `null` mostra todo o período. */
  const [month, setMonth] = useState<string | null>(initialFilters?.month === undefined ? currentMonth : initialFilters.month);
  const [page, setPage] = useState(0);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [transferSubmitting, setTransferSubmitting] = useState(false);
  const [transferError, setTransferError] = useState('');
  const search = useDebounced(query.trim(), SEARCH_DELAY_MS);
  const editing = panel?.kind === 'transaction' ? panel.editing : null;

  const result = useAsync(
    () => fetchMovements({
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
  // Transferências não têm categoria: com uma categoria escolhida, o filtro de tipo não as oferece.
  const visibleTypeOptions = categoryId ? typeOptions.filter(option => option.value !== 'TRANSFERENCIA') : typeOptions;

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
        setPanel(null);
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

  async function handleTransfer(input: SaveTransferInput): Promise<boolean> {
    setTransferSubmitting(true);
    try {
      await createTransfer(input);
      setTransferError('');
      setActionError('');
      setNotice('Transferência registrada.');
      setPanel(null);
      return true;
    } catch (reason) {
      setTransferError(errorMessage(reason, 'Não foi possível registrar a transferência.'));
      return false;
    } finally {
      setTransferSubmitting(false);
    }
  }

  async function handleDelete(movement: Movement) {
    const isTransfer = movement.type === 'TRANSFERENCIA';
    setDeletingId(movement.id);
    setActionError('');
    try {
      await (isTransfer ? deleteTransfer(movement.id) : deleteTransaction(movement.id));
      if (editing?.id === movement.id) {
        setPanel(null);
      }
      setNotice(isTransfer ? 'Transferência excluída.' : `"${movement.description}" foi excluída.`);
    } catch (reason) {
      setNotice('');
      setActionError(errorMessage(reason, isTransfer ? 'Não foi possível excluir a transferência.' : 'Não foi possível excluir a transação.'));
    } finally {
      setDeletingId(null);
    }
  }

  function openPanel(next: Panel) {
    setNotice('');
    setTransferError('');
    setPanel(next);
  }

  const outlineButton = 'inline-flex h-10 items-center gap-2 rounded-lg border border-finno-line bg-finno-panel px-3.5 font-semibold hover:bg-finno-raised disabled:cursor-not-allowed disabled:opacity-50';
  const greenButton = 'inline-flex h-10 items-center gap-2 rounded-lg bg-finno-green px-3.5 font-bold text-finno-green-ink hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <h1 className="text-[22px] font-semibold">Transações</h1>
        <div className="ml-auto flex gap-2">
          <button
            className={outlineButton}
            disabled={accounts.length < 2}
            onClick={() => openPanel({ kind: 'transfer' })}
            title={accounts.length < 2 ? 'Cadastre pelo menos duas contas para transferir entre elas' : undefined}
            type="button"
          >
            <ArrowLeftRight aria-hidden="true" size={16} />
            Transferir
          </button>
          <button
            className={greenButton}
            disabled={accounts.length === 0}
            onClick={() => openPanel({ kind: 'transaction', editing: null })}
            title={accounts.length === 0 ? 'Cadastre uma conta em Contas para registrar transações' : undefined}
            type="button"
          >
            <Plus aria-hidden="true" size={16} />
            Nova transação
          </button>
        </div>
      </div>

      {accounts.length === 0 && (
        <p className="text-sm text-finno-muted">
          Cadastre uma conta em <strong className="text-finno-ink">Contas</strong> para registrar transações.
        </p>
      )}

      {/* Totais do filtro inteiro, não só da página; transferências ficam à parte (ADR 0007). */}
      {data && (
        <section aria-label="Totais do filtro" className="panel px-3 py-2.5 sm:px-4 sm:py-3">
          {/* No celular, uma linha por total (nome à esquerda, valor à direita); a partir de sm, três colunas. */}
          <dl className="grid gap-1 sm:grid-cols-3 sm:gap-2">
            {[
              { label: 'Entradas', value: signedTotal(data.revenueCents), tone: 'text-finno-green' },
              { label: 'Saídas', value: signedTotal(-data.expenseCents), tone: 'text-finno-red' },
              { label: 'Transferências', value: formatBRL(data.transfersCents), tone: 'text-finno-ink' },
            ].map(item => (
              <div className="flex items-baseline justify-between gap-3 sm:block" key={item.label}>
                <dt className="text-xs text-finno-muted">{item.label}</dt>
                <dd className={`num whitespace-nowrap text-sm font-semibold sm:text-lg ${item.tone}`}>{item.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <section aria-label="Lista de transações" className="panel min-w-0 p-3">
        <div className="flex flex-wrap gap-2 pb-3">
          <div aria-label="Período" className="flex items-center rounded-lg border border-finno-line bg-finno-field p-0.5" role="group">
            {month ? (
              <>
                <MonthNavigator max={currentMonth} month={month} onChange={next => changeFilter(() => setMonth(next))} />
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
              placeholder="Buscar"
                  title="Busca na descrição e, nas transferências, também no nome das contas"
              type="search"
              value={query}
            />
          </label>
          <div aria-label="Tipo" className="flex rounded-lg border border-finno-line bg-finno-field p-0.5" role="group">
            {visibleTypeOptions.map(option => (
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
              onChange={event => changeFilter(() => {
                setCategoryId(event.target.value);
                if (event.target.value && typeFilter === 'TRANSFERENCIA') {
                  setTypeFilter('all');
                }
              })}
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
            <MovementsTable
              busyId={deletingId}
              caption="Transações filtradas"
              categories={categories}
              editingId={editing?.id}
              emptyMessage={hasFilters ? 'Nenhum lançamento com esses filtros.' : month ? `Nenhum lançamento em ${formatMonthLabel(month).toLowerCase()}.` : 'Nenhum lançamento registrado.'}
              movements={data.items}
              onDelete={movement => void handleDelete(movement)}
              onEdit={movement => openPanel({ kind: 'transaction', editing: toTransaction(movement) })}
            />
            {/* Rodapé da tabela: quantos lançamentos o filtro inteiro tem e, se houver mais de uma, as páginas. */}
            <div className="flex flex-wrap items-center gap-2 pt-3 text-[13px]">
              <p aria-live="polite" className="num text-finno-muted">
                {total} {total === 1 ? 'lançamento' : 'lançamentos'}
              </p>
              {data.totalPages > 1 && (
                <nav aria-label="Páginas" className="ml-auto flex items-center gap-2">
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
            </div>
          </>
        )}
      </section>

      {panel?.kind === 'transaction' && (
        <SidePanel onClose={() => setPanel(null)} title={panel.editing ? 'Editar transação' : 'Nova transação'}>
          <TransactionForm
            accounts={accounts}
            categories={categories}
            editing={panel.editing}
            key={panel.editing?.id ?? 'new'}
            now={now}
            onCancel={() => setPanel(null)}
            onManageCategories={onManageCategories}
            onSubmit={handleSubmit}
            timeZone={timeZone}
          />
        </SidePanel>
      )}
      {panel?.kind === 'transfer' && (
        <SidePanel
          description="Move dinheiro entre suas contas. Não conta como receita nem despesa e não muda o seu total."
          onClose={() => setPanel(null)}
          title="Nova transferência"
        >
          <TransferForm
            accounts={accounts}
            feedback={transferError}
            feedbackType="error"
            initialSourceId={accountId || undefined}
            isSubmitting={transferSubmitting}
            now={now}
            onCancel={() => setPanel(null)}
            onSubmit={handleTransfer}
            timeZone={timeZone}
          />
        </SidePanel>
      )}
    </>
  );
}
