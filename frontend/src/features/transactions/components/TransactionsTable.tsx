import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { formatLocalDateTime } from '../../../shared/lib/dateTime';
import { formatBRL, formatDayMonth } from '../../../shared/lib/format';
import type { Category, Transaction } from '../../finance/model';
import { signedAmount } from '../../finance/summary';

type TransactionsTableProps = {
  transactions: Transaction[];
  /** Usadas só para a cor do marcador; o nome vem da própria transação. */
  categories: Category[];
  caption: string;
  emptyMessage?: string;
  /** Com `onEdit` e `onDelete`, a tabela ganha a coluna de ações. */
  onEdit?: (transaction: Transaction) => void;
  onDelete?: (transaction: Transaction) => void;
  editingId?: string | null;
  /** Transação sendo excluída; seus botões ficam desativados. */
  busyId?: string | null;
};

export default function TransactionsTable({
  transactions,
  categories,
  caption,
  emptyMessage = 'Nenhuma transação encontrada.',
  onEdit,
  onDelete,
  editingId,
  busyId,
}: TransactionsTableProps) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const categoryById = new Map(categories.map(category => [category.id, category]));
  const hasActions = Boolean(onEdit && onDelete);
  const baseCell = 'border-t border-finno-line-soft px-2 py-2 sm:px-2.5';
  const cell = `${baseCell} whitespace-nowrap`;
  const iconButton = 'grid size-9 place-items-center rounded-md text-finno-muted hover:bg-finno-raised hover:text-finno-ink';

  return (
    <div className="relative overflow-x-auto">
      <table className="w-full border-collapse text-left text-[13px]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-xs text-finno-muted">
            <th className="px-2.5 pb-2 font-medium" scope="col">Data</th>
            <th className="px-2.5 pb-2 font-medium" scope="col">Descrição</th>
            <th className="hidden px-2.5 pb-2 font-medium sm:table-cell" scope="col">Categoria</th>
            <th className="hidden px-2.5 pb-2 font-medium md:table-cell" scope="col">Conta</th>
            <th className="px-2.5 pb-2 text-right font-medium" scope="col">Valor</th>
            {hasActions && <th className="w-px px-2.5 pb-2 text-right font-medium" scope="col"><span className="sr-only">Ações</span></th>}
          </tr>
        </thead>
        <tbody>
          {transactions.length === 0 && (
            <tr>
              <td className={`${cell} py-8 text-center text-finno-muted`} colSpan={hasActions ? 6 : 5}>{emptyMessage}</td>
            </tr>
          )}
          {transactions.map((transaction, index) => {
            const category = categoryById.get(transaction.categoryId);
            const isRevenue = transaction.type === 'ENTRADA';
            const isEditing = transaction.id === editingId;
            const rowTone = isEditing ? 'bg-finno-green/10' : index % 2 === 0 ? 'bg-white/[0.015]' : '';
            return (
              <tr className={rowTone} key={transaction.id}>
                <td className={`${cell} num text-finno-muted`} title={formatLocalDateTime(transaction.paidAt)}>
                  {formatDayMonth(transaction.paidAt.slice(0, 10))}
                </td>
                <td className={`${baseCell} font-medium`}>
                  {transaction.description}
                  {/* Em telas estreitas, categoria e conta descem para baixo da descrição. */}
                  <span className="block text-xs font-normal text-finno-muted sm:hidden">
                    {transaction.categoryLabel} · {transaction.accountLabel}
                  </span>
                </td>
                <td className={`${cell} hidden sm:table-cell`}>
                  <span aria-hidden="true" className="mr-2 inline-block size-2 rounded-full" style={{ backgroundColor: category?.color }} />
                  {transaction.categoryLabel}
                </td>
                <td className={`${cell} hidden text-finno-muted md:table-cell`}>{transaction.accountLabel}</td>
                <td className={`${cell} num text-right font-medium ${isRevenue ? 'text-finno-green' : 'text-finno-ink'}`}>
                  {formatBRL(signedAmount(transaction), { signed: true })}
                </td>
                {hasActions && (
                  <td className={`${cell} w-px py-1 text-right`}>
                    {confirmingId === transaction.id ? (
                      <span className="inline-flex items-center gap-1">
                        <button
                          aria-label={`Confirmar exclusão de ${transaction.description}`}
                          className="h-9 rounded-md bg-finno-red/15 px-2.5 text-xs font-semibold text-finno-red hover:bg-finno-red/25"
                          onClick={() => {
                            setConfirmingId(null);
                            onDelete?.(transaction);
                          }}
                          type="button"
                        >
                          Excluir
                        </button>
                        <button className="h-9 rounded-md px-2 text-xs text-finno-muted hover:text-finno-ink" onClick={() => setConfirmingId(null)} type="button">
                          Cancelar
                        </button>
                      </span>
                    ) : (
                      <span className="inline-flex gap-0.5">
                        <button aria-label={`Editar ${transaction.description}`} className={iconButton} onClick={() => onEdit?.(transaction)} type="button">
                          <Pencil aria-hidden="true" size={15} />
                        </button>
                        <button
                          aria-label={`Excluir ${transaction.description}`}
                          className={`${iconButton} disabled:opacity-50`}
                          disabled={busyId === transaction.id}
                          onClick={() => setConfirmingId(transaction.id)}
                          type="button"
                        >
                          <Trash2 aria-hidden="true" size={15} />
                        </button>
                      </span>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
