import { ArrowDownLeft, ArrowUpRight, Pencil, Trash2 } from 'lucide-react';
import { dateFormatter, formatCurrency } from '../../../shared/lib/financeFormat';
import type { Transaction } from '../model/transaction';

interface TransactionListProps {
  transactions: Transaction[];
  emptyMessage?: string;
  onEdit?: (transaction: Transaction) => void;
  onDelete?: (transaction: Transaction) => void;
  deletingId?: string | null;
}

export default function TransactionList({
  transactions,
  emptyMessage = 'Nenhuma movimentação encontrada neste intervalo.',
  onEdit,
  onDelete,
  deletingId,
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
            <div className="flex shrink-0 items-center gap-2">
              <span className={`whitespace-nowrap text-right text-sm font-bold ${isIncome ? 'text-finno-positive' : 'text-finno-negative'}`}>
                {isIncome ? '+' : '−'} {formatCurrency(transaction.amount)}
              </span>
              {onEdit && (
                <button
                  aria-label={`Editar ${transaction.description}`}
                  className="grid size-9 place-items-center rounded-md text-finno-muted hover:bg-finno-canvas hover:text-finno-green"
                  onClick={() => onEdit(transaction)}
                  type="button"
                >
                  <Pencil aria-hidden="true" size={16} />
                </button>
              )}
              {onDelete && (
                <button
                  aria-label={`Excluir ${transaction.description}`}
                  className="grid size-9 place-items-center rounded-md text-finno-muted hover:bg-finno-canvas hover:text-finno-negative disabled:opacity-50"
                  disabled={deletingId === transaction.id}
                  onClick={() => onDelete(transaction)}
                  type="button"
                >
                  <Trash2 aria-hidden="true" size={16} />
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
