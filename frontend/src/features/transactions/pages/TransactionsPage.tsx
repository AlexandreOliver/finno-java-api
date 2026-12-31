import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Plus } from 'lucide-react';
import MonthNavigator from '../../../shared/components/MonthNavigator';
import MultiSelect from '../../../shared/components/MultiSelect';
import SidePanel from '../../../shared/components/SidePanel';
import { ErrorNote, LoadingNote } from '../../../shared/components/Status';
import { browserTimeZone, nowLocalDateTime } from '../../../shared/lib/dateTime';
import { formatMonthLabel } from '../../../shared/lib/format';
import { errorMessage, useAsync } from '../../../shared/lib/useAsync';
import { deleteTransfer as apiDeleteTransfer } from '../../transfers/api/transfersApi';
import { useFinanceData } from '../../finance/FinanceDataContext';
import { moneyAccounts, netWorthAccounts, outsideAccountIds } from '../../accounts/model/account';
import type { Category, SaveTransactionInput, SaveTransferInput, Transaction } from '../../finance/model';
import { monthRange } from '../../finance/summary';
import { fetchMovements } from '../../movements/api/movementsApi';
import MovementsTable, { type RefundAction } from '../../movements/components/MovementsTable';
import { movementKey, transferKind, type Movement, type MovementType } from '../../movements/model/movement';
import { deleteRefund, stopExpectingRefund } from '../../refunds/api/refundsApi';
import RefundForm from '../../refunds/components/RefundForm';
import TransferForm from '../../transfers/components/TransferForm';
import { changeTransactionsCategory, deleteTransaction as apiDeleteTransaction } from '../api/transactionsApi';
import MovementTotals from '../components/MovementTotals';
import BulkCategoryForm from '../components/BulkCategoryForm';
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

/** `AWAITING` não é um tipo: são as compras que aguardam reembolso (ADR 0042). */
type TypeFilter = 'all' | 'AWAITING' | MovementType;
type Panel = { kind: 'transaction'; editing: Transaction | null } | { kind: 'transfer' } | { kind: 'category' }
  | { kind: 'refund'; purchase: Movement; action: 'receive' | 'expect' };

export const PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 300;

const typeOptions: { value: TypeFilter; label: string }[] = [
  { value: 'all', label: 'Todos os tipos' },
  { value: 'ENTRADA', label: 'Receitas' },
  { value: 'SAIDA', label: 'Despesas' },
  { value: 'TRANSFERENCIA', label: 'Transferências' },
  { value: 'REEMBOLSO', label: 'Reembolsos' },
  { value: 'AWAITING', label: 'Aguardando reembolso' },
];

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
 * formulários abrem no painel lateral. As caixas de seleção valem entre as páginas do mesmo filtro
 * e servem ao subtotal, à exclusão (ADR 0032) e à troca de categoria em lote (ADR 0035).
 */
export default function TransactionsPage({ now, onManageCategories, timeZone = browserTimeZone(), initialFilters }: TransactionsPageProps) {
  const { accounts, categories, version, createTransaction, updateTransaction, deleteTransaction, createTransfer, deleteTransfer, runWrite } = useFinanceData();
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>(initialFilters?.type ?? 'all');
  const [accountIds, setAccountIds] = useState<string[]>(initialFilters?.accountId ? [initialFilters.accountId] : []);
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
  /** Itens marcados, por `movementKey`; guarda o item porque ele pode estar em outra página. */
  const [selection, setSelection] = useState<ReadonlyMap<string, Movement>>(new Map());
  const [confirmingBulk, setConfirmingBulk] = useState(false);
  const [changingCategory, setChangingCategory] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<number | null>(null);
  const search = useDebounced(query.trim(), SEARCH_DELAY_MS);
  const editing = panel?.kind === 'transaction' ? panel.editing : null;

  const accountsKey = accountIds.join(',');
  const result = useAsync(
    () => fetchMovements({
      ...(month ? monthRange(month) : {}),
      type: typeFilter === 'all' || typeFilter === 'AWAITING' ? undefined : typeFilter,
      awaitingRefund: typeFilter === 'AWAITING' || undefined,
      accountIds,
      categoryId: categoryId || undefined,
      q: search || undefined,
      page,
      size: PAGE_SIZE,
      timeZone,
    }),
    [month, typeFilter, accountsKey, categoryId, search, page, timeZone, version],
    'Não foi possível carregar as transações.',
  );
  const data = result.data;
  const hasFilters = Boolean(search || typeFilter !== 'all' || accountIds.length > 0 || categoryId);
  const total = data?.totalElements ?? 0;
  // Transferências e reembolsos não têm categoria: com uma categoria escolhida, o filtro de tipo não os oferece.
  const visibleTypeOptions = categoryId ? typeOptions.filter(option => option.value !== 'TRANSFERENCIA' && option.value !== 'REEMBOLSO') : typeOptions;

  // Uma exclusão pode esvaziar a última página: volta para a anterior.
  useEffect(() => {
    if (data && page > 0 && data.items.length === 0 && page >= data.totalPages) {
      setPage(Math.max(0, data.totalPages - 1));
    }
  }, [data, page]);

  // Outro filtro, outra seleção: nada fora da vista pode ser excluído junto.
  useEffect(() => {
    updateSelection(() => new Map());
  }, [month, typeFilter, accountsKey, categoryId, search]);

  const outsideIds = useMemo(() => outsideAccountIds(accounts), [accounts]);
  const canTransfer = netWorthAccounts(accounts).length > 0 && moneyAccounts(accounts).length >= 2;
  const selected = useMemo(() => [...selection.values()], [selection]);
  const selectedKeys = useMemo(() => new Set(selection.keys()), [selection]);

  function updateSelection(change: (current: ReadonlyMap<string, Movement>) => ReadonlyMap<string, Movement>) {
    setSelection(change);
    setConfirmingBulk(false);
  }

  function toggleSelection(movements: Movement[], checked: boolean) {
    updateSelection(current => {
      const next = new Map(current);
      movements.forEach(movement => (checked ? next.set(movementKey(movement), movement) : next.delete(movementKey(movement))));
      return next;
    });
  }

  /** Tira da seleção o que foi excluído ou editado: os valores guardados não valem mais. */
  function deselect(ids: ReadonlySet<string>) {
    updateSelection(current => new Map([...current].filter(([, movement]) => !ids.has(movement.id))));
  }

  function changeFilter(apply: () => void) {
    apply();
    setPage(0);
  }

  function clearFilters() {
    changeFilter(() => {
      setQuery('');
      setTypeFilter('all');
      setAccountIds([]);
      setCategoryId('');
    });
  }

  async function handleSubmit(input: SaveTransactionInput): Promise<string> {
    try {
      if (editing) {
        await updateTransaction(editing.id, input);
        deselect(new Set([editing.id]));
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
    const isRefund = movement.type === 'REEMBOLSO';
    setDeletingId(movement.id);
    setActionError('');
    try {
      await (isTransfer ? deleteTransfer(movement.id) : isRefund ? runWrite(() => deleteRefund(movement.id)) : deleteTransaction(movement.id));
      deselect(new Set([movement.id]));
      if (editing?.id === movement.id) {
        setPanel(null);
      }
      setNotice(isTransfer ? (movement.counterparty ? `${transferKind(movement)} excluíd${transferKind(movement) === 'Devolução' ? 'a' : 'o'}.` : 'Transferência excluída.') : isRefund ? `Reembolso de "${movement.description}" excluído.` : `"${movement.description}" foi excluída.`);
    } catch (reason) {
      setNotice('');
      setActionError(errorMessage(reason, isTransfer ? 'Não foi possível excluir a transferência.' : isRefund ? 'Não foi possível excluir o reembolso.' : 'Não foi possível excluir a transação.'));
    } finally {
      setDeletingId(null);
    }
  }

  /**
   * Exclui os marcados um a um, pelas rotas que já existem, e recarrega uma vez no fim. Uma falha
   * não interrompe as demais: o que falhou continua marcado, para tentar de novo.
   */
  async function handleBulkDelete() {
    // Parcelas da mesma compra têm o mesmo id e são excluídas juntas (ADR 0025).
    // Reembolsos vão antes: a API só exclui uma compra depois deles (ADR 0042).
    const targets = [...new Map(selected.map(movement => [movement.id, movement])).values()]
      .sort((a, b) => Number(b.type === 'REEMBOLSO') - Number(a.type === 'REEMBOLSO'));
    const deleted = new Set<string>();
    let firstError = '';
    let reloadFailed = false;
    setBulkProgress(0);
    setNotice('');
    setActionError('');
    try {
      await runWrite(async () => {
        for (const [index, movement] of targets.entries()) {
          try {
            await (movement.type === 'TRANSFERENCIA' ? apiDeleteTransfer(movement.id)
              : movement.type === 'REEMBOLSO' ? deleteRefund(movement.id) : apiDeleteTransaction(movement.id));
            deleted.add(movement.id);
          } catch (reason) {
            firstError ||= errorMessage(reason, 'Tente de novo.');
          }
          setBulkProgress(index + 1);
        }
      });
    } catch {
      // As exclusões tratam os próprios erros; aqui só chega a falha ao recarregar as contas.
      reloadFailed = true;
    }
    deselect(deleted);
    setBulkProgress(null);
    if (deleted.size > 0) {
      setNotice(deleted.size === 1 ? '1 lançamento excluído.' : `${deleted.size} lançamentos excluídos.`);
    }
    const failed = targets.length - deleted.size;
    if (failed > 0) {
      setActionError(`${failed === 1 ? '1 lançamento não foi excluído e continua marcado' : `${failed} lançamentos não foram excluídos e continuam marcados`}. ${firstError}`);
    } else if (reloadFailed) {
      setActionError('Não foi possível atualizar o saldo das contas. Recarregue a página.');
    }
  }

  /** Grava um reembolso ou a espera por um e fecha o painel (ADR 0042). */
  async function writeRefund(purchase: Movement, write: () => Promise<void>, success: string): Promise<string> {
    try {
      await runWrite(write);
    } catch (reason) {
      return errorMessage(reason, 'Não foi possível salvar o reembolso.');
    }
    deselect(new Set([purchase.id]));
    setPanel(null);
    setActionError('');
    setNotice(success);
    return '';
  }

  async function handleRefundAction(movement: Movement, action: RefundAction) {
    if (action !== 'stopExpecting') {
      openPanel({ kind: 'refund', purchase: movement, action });
      return;
    }
    setNotice('');
    setActionError(await writeRefund(movement, () => stopExpectingRefund(movement.id), `"${movement.description}" não aguarda mais reembolso.`));
  }

  /** Troca a categoria de todos os marcados numa chamada só (ADR 0035). */
  async function handleBulkCategory(category: Category): Promise<string> {
    // Parcelas da mesma compra têm o mesmo id e mudam juntas (ADR 0025).
    const ids = new Set(selected.map(movement => movement.id));
    let changed = false;
    setNotice('');
    setActionError('');
    setChangingCategory(true);
    try {
      await runWrite(async () => {
        await changeTransactionsCategory([...ids], category.id);
        changed = true;
      });
    } catch (reason) {
      if (!changed) {
        return errorMessage(reason, 'Não foi possível trocar a categoria.');
      }
      setActionError('Não foi possível atualizar o saldo das contas. Recarregue a página.');
    } finally {
      setChangingCategory(false);
    }
    setPanel(null);
    deselect(ids);
    setNotice(ids.size === 1 ? `1 lançamento foi para ${category.label}.` : `${ids.size} lançamentos foram para ${category.label}.`);
    return '';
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
            disabled={!canTransfer}
            onClick={() => openPanel({ kind: 'transfer' })}
            title={!canTransfer ? 'Cadastre pelo menos duas contas para transferir entre elas' : undefined}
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
        <MovementTotals
          confirming={confirmingBulk}
          deletedSoFar={bulkProgress}
          onAskDelete={() => setConfirmingBulk(true)}
          onCancelDelete={() => setConfirmingBulk(false)}
          onChangeCategory={() => openPanel({ kind: 'category' })}
          onClear={() => updateSelection(() => new Map())}
          onConfirmDelete={() => void handleBulkDelete()}
          outsideAccountIds={outsideIds}
          selected={selected}
          totals={data}
        />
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
                  title="Busca na descrição, no nome da pessoa dos empréstimos e, nas transferências, também no nome das contas"
              type="search"
              value={query}
            />
          </label>
          <label>
            <span className="sr-only">Filtrar por tipo</span>
            <select
              className="field h-10 w-auto text-[13px]"
              onChange={event => {
                const next = visibleTypeOptions.find(option => option.value === event.target.value)?.value ?? 'all';
                changeFilter(() => {
                  setTypeFilter(next);
                  // O que ainda se espera pode ser de uma compra de qualquer mês.
                  if (next === 'AWAITING') {
                    setMonth(null);
                  }
                });
              }}
              value={typeFilter}
            >
              {visibleTypeOptions.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          <MultiSelect
            allLabel="Todas as contas"
            countLabel={count => `${count} contas`}
            label="Filtrar por conta"
            onChange={next => changeFilter(() => setAccountIds(next))}
            options={accounts.map(account => ({ value: account.id, label: account.label }))}
            values={accountIds}
          />
          <label>
            <span className="sr-only">Filtrar por categoria</span>
            <select
              className="field h-10 w-auto text-[13px]"
              onChange={event => changeFilter(() => {
                setCategoryId(event.target.value);
                if (event.target.value && (typeFilter === 'TRANSFERENCIA' || typeFilter === 'REEMBOLSO')) {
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
              actionsDisabled={bulkProgress !== null}
              busyId={deletingId}
              caption="Transações filtradas"
              categories={categories}
              editingId={editing?.id}
              emptyMessage={hasFilters ? 'Nenhum lançamento com esses filtros.' : month ? `Nenhum lançamento em ${formatMonthLabel(month).toLowerCase()}.` : 'Nenhum lançamento registrado.'}
              movements={data.items}
              outsideAccountIds={outsideIds}
              onDelete={movement => void handleDelete(movement)}
              selection={{ keys: selectedKeys, onChange: toggleSelection, disabled: result.loading || bulkProgress !== null }}
              onRefund={(movement, action) => void handleRefundAction(movement, action)}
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
      {panel?.kind === 'category' && (
        // Durante a gravação o painel não fecha, para o resultado não se perder.
        <SidePanel onClose={() => !changingCategory && setPanel(null)} title="Trocar categoria">
          <BulkCategoryForm
            categories={categories}
            onCancel={() => setPanel(null)}
            onSubmit={handleBulkCategory}
            selected={selected}
          />
        </SidePanel>
      )}
      {panel?.kind === 'refund' && (
        <SidePanel
          description={panel.action === 'receive'
            ? 'O valor sai da despesa, no mês da compra, e não conta como receita.'
            : 'A compra continua como despesa até o dinheiro entrar.'}
          onClose={() => setPanel(null)}
          title={panel.action === 'receive' ? 'Reembolso' : 'Aguardar reembolso'}
        >
          <RefundForm
            accounts={accounts}
            key={`${panel.purchase.id}-${panel.action}`}
            kind={panel.action}
            now={now}
            onCancel={() => setPanel(null)}
            onSubmit={write => writeRefund(panel.purchase, write, panel.action === 'receive'
              ? `Reembolso de "${panel.purchase.description}" registrado.`
              : `"${panel.purchase.description}" aguarda reembolso.`)}
            purchase={panel.purchase}
            timeZone={timeZone}
          />
        </SidePanel>
      )}
      {panel?.kind === 'transfer' && (
        <SidePanel
          description="Move dinheiro entre suas contas. Só conta como despesa quando vai para uma conta fora do patrimônio."
          onClose={() => setPanel(null)}
          title="Nova transferência"
        >
          <TransferForm
            accounts={accounts}
            categories={categories}
            feedback={transferError}
            feedbackType="error"
            initialSourceId={accountIds.length === 1 ? accountIds[0] : undefined}
            initialTargetId={accountIds.length === 1 && outsideIds.has(accountIds[0]) ? accountIds[0] : undefined}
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
