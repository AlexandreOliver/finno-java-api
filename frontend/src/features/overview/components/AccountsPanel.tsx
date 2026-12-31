import { formatBRL } from '../../../shared/lib/format';
import AccountTypeIcon from '../../accounts/components/AccountTypeIcon';
import { accountDetail } from '../../finance/model';
import type { AccountChange } from '../model/summary';

type AccountsPanelProps = {
  accounts: AccountChange[];
  onManage?: () => void;
  /** Nome do mês escolhido, quando não é o atual: os saldos continuam sendo os de hoje. */
  monthName?: string;
};

export default function AccountsPanel({ accounts, onManage, monthName }: AccountsPanelProps) {
  return (
    <section className="panel flex-[1_1_300px]">
      <div className="mb-3 flex justify-between gap-2">
        <h2 className="text-sm font-semibold">Contas</h2>
        {onManage && (
          <button className="font-medium text-finno-green hover:underline" onClick={onManage} type="button">Gerenciar</button>
        )}
      </div>
      {monthName && accounts.length > 0 && (
        <p className="-mt-1.5 mb-2 text-xs text-finno-muted">Saldos de hoje; variação em {monthName}.</p>
      )}
      {accounts.length === 0 ? (
        <p className="text-finno-muted">Nenhuma conta cadastrada.</p>
      ) : (
        <ul>
          {accounts.map(account => (
            <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2.5 gap-y-0.5 border-t border-finno-line py-2.5" key={account.accountId}>
              <span className="font-medium">{account.label}</span>
              <span className="num text-right font-semibold">{formatBRL(account.balanceCents)}</span>
              <span className="flex items-center gap-1.5 text-xs text-finno-muted">
                <AccountTypeIcon type={account.type} />
                {accountDetail(account)}
              </span>
              <span
                className={`num text-right text-xs ${
                  account.changeCents > 0 ? 'text-finno-green' : account.changeCents < 0 ? 'text-finno-red' : 'text-finno-muted'
                }`}
              >
                {account.changeCents === 0 ? 'Sem variação' : formatBRL(account.changeCents, { signed: true })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
