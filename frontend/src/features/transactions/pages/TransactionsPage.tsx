import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../../shared/api/ApiError';
import { currentMonthRange } from '../../../shared/lib/financeFormat';
import TransactionChart from '../components/TransactionChart';
import TransactionList from '../components/TransactionList';
import { fetchTransactions } from '../api/transactionsApi';
import type { Transaction } from '../model/transaction';

export default function TransactionsPage() {
  const defaultRange = currentMonthRange();
  const [from, setFrom] = useState(defaultRange.from);
  const [to, setTo] = useState(defaultRange.to);
  const [appliedFrom, setAppliedFrom] = useState(defaultRange.from);
  const [appliedTo, setAppliedTo] = useState(defaultRange.to);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setFeedback('');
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
    if (from > to) {
      setFeedback('A data inicial deve ser anterior à data final.');
      return;
    }

    setAppliedFrom(from);
    setAppliedTo(to);
  }

  return (
    <section aria-labelledby="transactions-title">
      <p className="text-sm font-bold uppercase tracking-wide text-finno-green">Movimentações financeiras</p>
      <h1 className="mt-2 font-display text-4xl text-finno-green-deep" id="transactions-title">Movimentações</h1>
      <p className="mt-3 leading-7 text-finno-muted">Consulte suas receitas e despesas por período.</p>

      <section className="mt-7 rounded-lg border border-finno-border bg-white p-5 sm:p-6">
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

        {feedback && <p className="mt-4 text-sm text-finno-negative" role="alert">{feedback}</p>}

        {isLoading ? (
          <p className="mt-6 text-sm text-finno-muted" role="status">Carregando transações...</p>
        ) : !feedback ? (
          <>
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
                <TransactionList transactions={transactions} />
              </section>
            </div>
          </>
        ) : null}
      </section>
    </section>
  );
}
