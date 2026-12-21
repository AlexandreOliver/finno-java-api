import { useState } from 'react';
import { formatBRL } from '../../../shared/lib/format';
import { useFinanceData } from '../../finance/FinanceDataContext';
import type { Transaction, TransactionInput, TransactionType } from '../../finance/model';
import { sortByDateDesc, totals } from '../../finance/summary';
import TransactionForm from '../components/TransactionForm';
import TransactionsTable from '../components/TransactionsTable';

type TransactionsPageProps = {
  today?: string;
};

type TypeFilter = 'all' | TransactionType;

const typeOptions: { value: TypeFilter; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'ENTRADA', label: 'Receitas' },
  { value: 'SAIDA', label: 'Despesas' },
];

export default function TransactionsPage({ today }: TransactionsPageProps) {
  const { transactions, accounts, categories, addTransaction, updateTransaction, deleteTransaction } = useFinanceData();
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [notice, setNotice] = useState('');

  const categoryLabel = new Map(categories.map(category => [category.id, category.label.toLowerCase()]));
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = sortByDateDesc(transactions).filter(transaction =>
    (typeFilter === 'all' || transaction.type === typeFilter) &&
    (!accountId || transaction.accountId === accountId) &&
    (!categoryId || transaction.categoryId === categoryId) &&
    (!normalizedQuery ||
      transaction.description.toLowerCase().includes(normalizedQuery) ||
      (categoryLabel.get(transaction.categoryId) ?? '').includes(normalizedQuery)),
  );
  const summary = totals(filtered);
  const hasFilters = Boolean(normalizedQuery || typeFilter !== 'all' || accountId || categoryId);

  function clearFilters() {
    setQuery('');
    setTypeFilter('all');
    setAccountId('');
    setCategoryId('');
  }

  function handleSubmit(input: TransactionInput) {
    if (editing) {
      updateTransaction(editing.id, input);
      setEditing(null);
      setNotice('Transação atualizada.');
    } else {
      addTransaction(input);
      setNotice('');
    }
  }

  function handleDelete(transaction: Transaction) {
    deleteTransaction(transaction.id);
    if (editing?.id === transaction.id) {
      setEditing(null);
    }
    setNotice(`"${transaction.description}" foi excluída.`);
  }

  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <h1 className="text-[22px] font-semibold">Transações</h1>
        <p aria-live="polite" className="num text-[13px] text-finno-muted">
          {filtered.length} {filtered.length === 1 ? 'transação' : 'transações'} · entradas{' '}
          <span className="text-finno-green">{formatBRL(summary.revenueCents)}</span> · saídas{' '}
          <span className="text-finno-red">{formatBRL(summary.expenseCents)}</span>
        </p>
      </div>

      <div className="flex flex-wrap items-start gap-3.5">
        <section aria-label="Lista de transações" className="panel flex-[999_1_560px] p-3">
          <div className="flex flex-wrap gap-2 pb-3">
            <label className="min-w-0 flex-[1_1_220px]">
              <span className="sr-only">Buscar</span>
              <input
                className="field h-10"
                onChange={event => setQuery(event.target.value)}
                placeholder="Buscar descrição ou categoria"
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
                  onClick={() => setTypeFilter(option.value)}
                  type="button"
                >
                  {option.label}
                </button>
              ))}
            </div>
            <label>
              <span className="sr-only">Filtrar por conta</span>
              <select className="field h-10 w-auto text-[13px]" onChange={event => setAccountId(event.target.value)} value={accountId}>
                <option value="">Todas as contas</option>
                {accounts.map(account => (
                  <option key={account.id} value={account.id}>{account.label}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Filtrar por categoria</span>
              <select className="field h-10 w-auto text-[13px]" onChange={event => setCategoryId(event.target.value)} value={categoryId}>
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
          <p aria-live="polite" className={notice ? 'pb-2 text-xs text-finno-green' : 'sr-only'}>{notice}</p>
          <TransactionsTable
            accounts={accounts}
            caption="Transações filtradas"
            categories={categories}
            editingId={editing?.id}
            emptyMessage={hasFilters ? 'Nenhuma transação com esses filtros.' : 'Nenhuma transação registrada.'}
            onDelete={handleDelete}
            onEdit={transaction => {
              setEditing(transaction);
              setNotice('');
            }}
            transactions={filtered}
          />
        </section>

        <TransactionForm
          accounts={accounts}
          categories={categories}
          editing={editing}
          key={editing?.id ?? 'new'}
          onCancelEdit={() => setEditing(null)}
          onSubmit={handleSubmit}
          today={today}
        />
      </div>
    </>
  );
}
