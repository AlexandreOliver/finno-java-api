import { useEffect, useMemo, useState } from 'react';
import { ApiError } from '../../../shared/api/ApiError';
import { currentMonthRange, formatCurrency } from '../../../shared/lib/financeFormat';
import { fetchAccounts } from '../../accounts/api/accountsApi';
import type { Account } from '../../accounts/model/account';
import { fetchTransactions } from '../../transactions/api/transactionsApi';
import TransactionChart from '../../transactions/components/TransactionChart';
import TransactionList from '../../transactions/components/TransactionList';
import type { Transaction } from '../../transactions/model/transaction';

export default function OverviewPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const range = useMemo(() => currentMonthRange(), []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchAccounts(), fetchTransactions(range.from, range.to)])
      .then(([accountResult, transactionResult]) => {
        if (active) {
          setAccounts(accountResult);
          setTransactions(transactionResult);
        }
      })
      .catch(error => {
        if (active) {
          setFeedback(error instanceof ApiError ? error.message : 'Não foi possível carregar o resumo financeiro.');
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
  }, [range]);

  const totals = useMemo(() => {
    const income = transactions.reduce(
      (total, transaction) => total + (transaction.type === 'ENTRADA' ? Math.round(transaction.amount * 100) : 0),
      0,
    );
    const expenses = transactions.reduce(
      (total, transaction) => total + (transaction.type === 'SAIDA' ? Math.round(transaction.amount * 100) : 0),
      0,
    );
    const balance = accounts.reduce((total, account) => total + Math.round(account.balance * 100), 0);

    return { income: income / 100, expenses: expenses / 100, balance: balance / 100 };
  }, [accounts, transactions]);

  return (
    <section aria-labelledby="overview-title">
      <p className="text-sm font-bold uppercase tracking-wide text-finno-green">Finanças pessoais</p>
      <h1 className="mt-2 font-display text-4xl text-finno-green-deep" id="overview-title">
        Visão geral
      </h1>
      <p className="mt-3 leading-7 text-finno-muted">Acompanhe seus saldos e movimentações em um só lugar.</p>

      {isLoading ? (
        <p className="mt-7 text-sm text-finno-muted" role="status">Carregando seu resumo financeiro...</p>
      ) : feedback ? (
        <p className="mt-7 text-sm text-finno-negative" role="alert">{feedback}</p>
      ) : (
        <>
          <section aria-label="Resumo do período e do saldo" className="mt-7 grid gap-4 sm:grid-cols-3">
            <article className="rounded-lg border border-finno-border bg-white p-5">
              <p className="text-sm font-semibold text-finno-muted">Saldo total nas carteiras</p>
              <p className="mt-2 font-display text-2xl text-finno-green-deep">{formatCurrency(totals.balance)}</p>
            </article>
            <article className="rounded-lg border border-finno-border bg-white p-5">
              <p className="text-sm font-semibold text-finno-muted">Receitas no mês</p>
              <p className="mt-2 font-display text-2xl text-finno-positive">{formatCurrency(totals.income)}</p>
            </article>
            <article className="rounded-lg border border-finno-border bg-white p-5">
              <p className="text-sm font-semibold text-finno-muted">Despesas no mês</p>
              <p className="mt-2 font-display text-2xl text-finno-negative">{formatCurrency(totals.expenses)}</p>
            </article>
          </section>

          <div className="mt-8 grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
            <section aria-labelledby="overview-chart-title" className="rounded-lg border border-finno-border bg-white p-5 sm:p-6">
              <h2 className="font-display text-xl text-finno-green-deep" id="overview-chart-title">Receitas x despesas no mês</h2>
              <TransactionChart income={totals.income} expenses={totals.expenses} />
            </section>
            <section aria-labelledby="overview-transactions-title" className="rounded-lg border border-finno-border bg-white p-5 sm:p-6">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-display text-xl text-finno-green-deep" id="overview-transactions-title">Movimentações recentes</h2>
                <span className="text-xs text-finno-muted">{transactions.length} no mês</span>
              </div>
              <TransactionList
                emptyMessage="Nenhuma movimentação neste mês."
                transactions={transactions.slice(0, 5)}
              />
            </section>
          </div>
        </>
      )}
    </section>
  );
}
