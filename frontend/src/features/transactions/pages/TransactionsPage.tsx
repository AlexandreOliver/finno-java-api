import { useEffect, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { ApiError } from '../../../shared/api/ApiError';
import { currentMonthRange, dateInputValue } from '../../../shared/lib/financeFormat';
import { fetchAccounts } from '../../accounts/api/accountsApi';
import type { Account } from '../../accounts/model/account';
import TransactionChart from '../components/TransactionChart';
import TransactionForm from '../components/TransactionForm';
import TransactionList from '../components/TransactionList';
import {
  createTransaction,
  deleteTransaction,
  fetchTransactions,
  updateTransaction,
} from '../api/transactionsApi';
import type { SaveTransactionInput, Transaction } from '../model/transaction';

export default function TransactionsPage() {
  const [defaultRange] = useState(() => currentMonthRange());
  const [from, setFrom] = useState(defaultRange.from);
  const [to, setTo] = useState(defaultRange.to);
  const [appliedFrom, setAppliedFrom] = useState(defaultRange.from);
  const [appliedTo, setAppliedTo] = useState(defaultRange.to);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingAccounts, setIsLoadingAccounts] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | undefined>();
  const [feedback, setFeedback] = useState('');
  const [success, setSuccess] = useState('');
  const [accountError, setAccountError] = useState('');

  useEffect(() => {
    let active = true;
    fetchTransactions(appliedFrom, appliedTo)
      .then(result => {
        if (active) {
          setTransactions(result);
        }
      })
      .catch(error => {
        if (active) {
          setFeedback(error instanceof ApiError ? error.message : 'Não foi possível carregar as transações.');
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [appliedFrom, appliedTo]);

  useEffect(() => {
    let active = true;
    fetchAccounts()
      .then(result => {
        if (active) {
          setAccounts(result);
        }
      })
      .catch(error => {
        if (active) {
          setAccountError(error instanceof ApiError ? error.message : 'Não foi possível carregar suas carteiras.');
        }
      })
      .finally(() => {
        if (active) {
          setIsLoadingAccounts(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const totals = transactions.reduce(
    (result, transaction) => {
      const amountInCents = Math.round(transaction.amount * 100);
      if (transaction.type === 'ENTRADA') {
        result.income += amountInCents;
      } else {
        result.expenses += amountInCents;
      }
      return result;
    },
    { income: 0, expenses: 0 },
  );

  function handlePeriodSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSuccess('');
    if (from > to) {
      setFeedback('A data inicial deve ser anterior à data final.');
      return;
    }

    setFeedback('');
    if (from !== appliedFrom || to !== appliedTo) {
      setIsLoading(true);
      setAppliedFrom(from);
      setAppliedTo(to);
    }
  }

  async function handleSave(input: SaveTransactionInput): Promise<boolean> {
    setFeedback('');
    setSuccess('');
    setIsSaving(true);

    let saved: Transaction;
    try {
      saved = editingTransaction
        ? await updateTransaction(editingTransaction.id, input)
        : await createTransaction(input);
    } catch (error) {
      setFeedback(error instanceof ApiError ? error.message : 'Não foi possível salvar a movimentação.');
      setIsSaving(false);
      return false;
    }

    const savedDate = dateInputValue(saved.paidAt);
    setTransactions(current => {
      const remaining = current.filter(transaction => transaction.id !== saved.id);
      if (savedDate < appliedFrom || savedDate > appliedTo) {
        return remaining;
      }
      return [...remaining, saved].sort(
        (left, right) => right.paidAt.localeCompare(left.paidAt) || right.id.localeCompare(left.id),
      );
    });
    setEditingTransaction(undefined);
    setIsFormOpen(false);
    setSuccess(editingTransaction ? 'Movimentação atualizada.' : 'Movimentação cadastrada.');
    setIsSaving(false);
    return true;
  }

  async function handleDelete(transaction: Transaction) {
    if (!window.confirm(`Excluir permanentemente a movimentação "${transaction.description}"?`)) {
      return;
    }

    setFeedback('');
    setSuccess('');
    setDeletingId(transaction.id);
    try {
      await deleteTransaction(transaction.id);
      setTransactions(current => current.filter(item => item.id !== transaction.id));
      setSuccess('Movimentação excluída e saldo atualizado.');
    } catch (error) {
      setFeedback(error instanceof ApiError ? error.message : 'Não foi possível excluir a movimentação.');
    } finally {
      setDeletingId(null);
    }
  }

  function handleEdit(transaction: Transaction) {
    setFeedback('');
    setSuccess('');
    setEditingTransaction(transaction);
    setIsFormOpen(true);
  }

  function handleNewTransaction() {
    setFeedback('');
    setSuccess('');
    setEditingTransaction(undefined);
    setIsFormOpen(true);
  }

  function handleCancelForm() {
    setEditingTransaction(undefined);
    setIsFormOpen(false);
  }

  return (
    <section aria-labelledby="transactions-title">
      <p className="text-sm font-bold uppercase tracking-wide text-finno-green">Movimentações financeiras</p>
      <h1 className="mt-2 font-display text-4xl text-finno-green-deep" id="transactions-title">Movimentações</h1>
      <p className="mt-3 leading-7 text-finno-muted">Registre receitas e despesas e consulte o histórico por período.</p>

      <section className="mt-7 rounded-lg border border-finno-border bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="font-display text-xl text-finno-green-deep">Período consultado</h2>
            <p className="mt-1 text-sm text-finno-muted">Os saldos das carteiras são atualizados ao salvar movimentações.</p>
          </div>
          <form className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]" onSubmit={handlePeriodSubmit}>
            <label className="text-xs font-semibold text-finno-muted">
              De
              <input
                aria-label="Data inicial"
                className="mt-1 block h-11 w-full rounded-md border border-finno-border bg-finno-canvas px-3 text-sm text-finno-ink focus:border-finno-green focus:outline-none"
                onChange={event => setFrom(event.target.value)}
                required
                type="date"
                value={from}
              />
            </label>
            <label className="text-xs font-semibold text-finno-muted">
              Até
              <input
                aria-label="Data final"
                className="mt-1 block h-11 w-full rounded-md border border-finno-border bg-finno-canvas px-3 text-sm text-finno-ink focus:border-finno-green focus:outline-none"
                onChange={event => setTo(event.target.value)}
                required
                type="date"
                value={to}
              />
            </label>
            <button
              className="h-11 self-end rounded-md bg-finno-green px-5 text-sm font-bold text-white transition-colors hover:bg-finno-green-deep"
              type="submit"
            >
              Filtrar
            </button>
          </form>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl text-finno-green-deep">Transações do período</h2>
          {!isLoadingAccounts && accounts.length > 0 && (
            <button
              className="inline-flex h-11 items-center gap-2 rounded-md bg-finno-green px-5 text-sm font-bold text-white transition-colors hover:bg-finno-green-deep"
              onClick={handleNewTransaction}
              type="button"
            >
              <Plus aria-hidden="true" size={18} />
              Nova movimentação
            </button>
          )}
        </div>

        {accountError && <p className="mt-4 text-sm text-finno-negative" role="alert">{accountError}</p>}
        {!isLoadingAccounts && !accountError && accounts.length === 0 && (
          <p className="mt-4 rounded-md border border-dashed border-finno-border p-4 text-sm text-finno-muted">
            Cadastre uma carteira na aba Carteiras antes de registrar movimentações.
          </p>
        )}
        {feedback && <p className="mt-4 text-sm text-finno-negative" role="alert">{feedback}</p>}
        {success && <p className="mt-4 text-sm text-finno-positive" role="status">{success}</p>}

        {isFormOpen && accounts.length > 0 && (
          <TransactionForm
            accounts={accounts}
            isSaving={isSaving}
            onCancel={handleCancelForm}
            onSubmit={handleSave}
            transaction={editingTransaction}
          />
        )}

        {isLoading ? (
          <p className="mt-6 text-sm text-finno-muted" role="status">Carregando transações...</p>
        ) : !feedback ? (
          <div className="mt-6 grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="rounded-md bg-finno-canvas p-4 sm:p-5">
              <h2 className="text-sm font-bold text-finno-green-deep">Receitas x despesas</h2>
              <TransactionChart income={totals.income / 100} expenses={totals.expenses / 100} />
            </div>
            <section aria-labelledby="transaction-list-title">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-sm font-bold text-finno-green-deep" id="transaction-list-title">Transações do período</h2>
                <span className="text-xs text-finno-muted">{transactions.length} movimentações</span>
              </div>
              <TransactionList
                deletingId={deletingId}
                onDelete={handleDelete}
                onEdit={handleEdit}
                transactions={transactions}
              />
            </section>
          </div>
        ) : null}
      </section>
    </section>
  );
}
