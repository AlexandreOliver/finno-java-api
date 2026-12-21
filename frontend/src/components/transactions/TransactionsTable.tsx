import { formatBRL, formatDayMonth } from '../../lib/format';
import { signedAmount } from '../../lib/summary';
import type { Account, Category, Transaction } from '../../types/finance';

type TransactionsTableProps = {
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  caption: string;
  emptyMessage?: string;
};

export default function TransactionsTable({
  transactions,
  categories,
  accounts,
  caption,
  emptyMessage = 'Nenhuma transação encontrada.',
}: TransactionsTableProps) {
  const categoryById = new Map(categories.map(category => [category.id, category]));
  const accountById = new Map(accounts.map(account => [account.id, account]));
  const cell = 'border-t border-finno-line-soft px-2.5 py-2.5 whitespace-nowrap';

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-[13px]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-xs text-finno-muted">
            <th className="px-2.5 pb-2 font-medium" scope="col">Data</th>
            <th className="px-2.5 pb-2 font-medium" scope="col">Descrição</th>
            <th className="px-2.5 pb-2 font-medium" scope="col">Categoria</th>
            <th className="px-2.5 pb-2 font-medium" scope="col">Conta</th>
            <th className="px-2.5 pb-2 text-right font-medium" scope="col">Valor</th>
          </tr>
        </thead>
        <tbody>
          {transactions.length === 0 && (
            <tr>
              <td className={`${cell} py-8 text-center text-finno-muted`} colSpan={5}>{emptyMessage}</td>
            </tr>
          )}
          {transactions.map((transaction, index) => {
            const category = categoryById.get(transaction.categoryId);
            const isRevenue = transaction.type === 'ENTRADA';
            return (
              <tr className={index % 2 === 0 ? 'bg-white/[0.015]' : undefined} key={transaction.id}>
                <td className={`${cell} num text-finno-muted`}>{formatDayMonth(transaction.paidAt)}</td>
                <td className={`${cell} font-medium`}>{transaction.description}</td>
                <td className={cell}>
                  <span aria-hidden="true" className="mr-2 inline-block size-2 rounded-full" style={{ backgroundColor: category?.color }} />
                  {category?.label ?? 'Sem categoria'}
                </td>
                <td className={`${cell} text-finno-muted`}>{accountById.get(transaction.accountId)?.label}</td>
                <td className={`${cell} num text-right font-medium ${isRevenue ? 'text-finno-green' : 'text-finno-ink'}`}>
                  {formatBRL(signedAmount(transaction), { signed: true })}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
