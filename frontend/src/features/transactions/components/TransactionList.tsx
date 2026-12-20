import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { dateFormatter, formatCurrency } from '../../../shared/lib/financeFormat';
import type { Transaction } from '../model/transaction';

interface TransactionListProps {
  transactions: Transaction[];
  emptyMessage?: string;
}

export default function TransactionList({
  transactions,
  emptyMessage = 'Nenhuma movimentação encontrada neste intervalo.',
}: TransactionListProps) {
  if (transactions.length === 0) {
    return (
      <p className="mt-4 rounded-md border border-dashed border-finno-border p-5 text-sm text-finno-muted">
        {emptyMessage}
      </p>
    );
  }

  return (
    <ul className="mt-2 divide-y divide-finno-border">
      {transactions.map(transaction => {
        const isIncome = transaction.type === 'ENTRADA';
        return (
          <li className="flex items-center gap-3 py-3" key={transaction.id}>
            <span className={`grid size-9 shrink-0 place-items-center rounded-full ${isIncome ? 'bg-finno-green-soft text-finno-positive' : 'bg-finno-canvas text-finno-negative'}`}>
              {isIncome
                ? <ArrowDownLeft aria-hidden="true" size={17} />
                : <ArrowUpRight aria-hidden="true" size={17} />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-finno-ink">{transaction.description}</p>
              <p className="mt-0.5 truncate text-xs text-finno-muted">
                {transaction.categoryLabel} · {transaction.accountLabel} · {dateFormatter.format(new Date(transaction.paidAt))}
              </p>
            </div>
            <span className={`whitespace-nowrap text-right text-sm font-bold ${isIncome ? 'text-finno-positive' : 'text-finno-negative'}`}>
              {isIncome ? '+' : '−'} {formatCurrency(transaction.amount)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
