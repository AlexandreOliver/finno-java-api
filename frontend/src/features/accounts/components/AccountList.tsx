import { Landmark, Wallet } from 'lucide-react';
import { formatCurrency } from '../../../shared/lib/financeFormat';
import type { Account } from '../model/account';

interface AccountListProps {
  accounts: Account[];
  isLoading: boolean;
}

export default function AccountList({ accounts, isLoading }: AccountListProps) {
  if (isLoading) {
    return <p className="mt-4 text-sm text-finno-muted" role="status">Carregando carteiras...</p>;
  }
  if (accounts.length === 0) {
    return (
      <p className="mt-4 rounded-lg border border-dashed border-finno-border bg-white p-6 text-sm text-finno-muted">
        Nenhuma carteira ou conta cadastrada.
      </p>
    );
  }

  return (
    <ul className="mt-4 grid gap-3 sm:grid-cols-2">
      {accounts.map(account => (
        <li className="flex items-center gap-4 rounded-lg border border-finno-border bg-white p-4" key={account.id}>
          <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-finno-green-soft text-finno-green">
            {account.type === 'CASH'
              ? <Wallet aria-hidden="true" size={20} />
              : <Landmark aria-hidden="true" size={20} />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold text-finno-ink">{account.label}</p>
            <p className="mt-1 truncate text-sm text-finno-muted">
              {account.type === 'CASH' ? 'Dinheiro físico' : account.institutionName}
            </p>
            <p className="mt-2 font-display text-lg text-finno-green-deep">{formatCurrency(account.balance)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
