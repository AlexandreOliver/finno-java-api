import { formatBRL } from '../../../shared/lib/format';
import { useFinanceData } from '../../finance/FinanceDataContext';
import { accountKindLabel } from '../../finance/model';
import { accountBalances, inMonth } from '../../finance/summary';
import AccountForm from '../components/AccountForm';

export default function AccountsPage() {
  const { accounts, transactions, referenceMonth, addAccount } = useFinanceData();
  const balances = accountBalances(accounts, inMonth(transactions, referenceMonth));
  const total = balances.reduce((sum, entry) => sum + entry.balanceCents, 0);
  const countByAccount = new Map<string, number>();
  for (const transaction of transactions) {
    countByAccount.set(transaction.accountId, (countByAccount.get(transaction.accountId) ?? 0) + 1);
  }

  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <h1 className="text-[22px] font-semibold">Contas</h1>
        <p className="num text-[13px] text-finno-muted">
          {accounts.length} {accounts.length === 1 ? 'conta' : 'contas'} · saldo total{' '}
          <span className="text-finno-ink">{formatBRL(total)}</span>
        </p>
      </div>

      <div className="flex flex-wrap items-start gap-3.5">
        <ul aria-label="Suas contas" className="grid flex-[999_1_560px] grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))] gap-3">
          {balances.map(({ account, balanceCents, changeCents }) => (
            <li className="panel flex flex-col gap-3" key={account.id}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{account.label}</p>
                  <p className="text-xs text-finno-muted">
                    {[accountKindLabel[account.kind], account.institutionName].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <span className="rounded-md bg-finno-raised px-2 py-0.5 text-[11px] text-finno-muted">
                  {countByAccount.get(account.id) ?? 0} mov.
                </span>
              </div>
              <p className={`num text-2xl font-semibold ${balanceCents < 0 ? 'text-finno-red' : ''}`}>{formatBRL(balanceCents)}</p>
              <p
                className={`num text-xs ${
                  changeCents > 0 ? 'text-finno-green' : changeCents < 0 ? 'text-finno-red' : 'text-finno-muted'
                }`}
              >
                {changeCents === 0 ? 'Sem variação no mês' : `${formatBRL(changeCents, { signed: true })} no mês`}
              </p>
            </li>
          ))}
        </ul>

        <AccountForm onSubmit={addAccount} />
      </div>
    </>
  );
}
