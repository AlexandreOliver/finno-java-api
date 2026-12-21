import { formatBRL } from '../../../shared/lib/format';
import { accountKindLabel, type Account } from '../../finance/model';

type AccountsPanelProps = {
  balances: { account: Account; balanceCents: number; changeCents: number }[];
  onManage?: () => void;
};

export default function AccountsPanel({ balances, onManage }: AccountsPanelProps) {
  return (
    <section className="panel flex-[1_1_300px]">
      <div className="mb-3 flex justify-between gap-2">
        <h2 className="text-sm font-semibold">Contas</h2>
        {onManage && (
          <button className="font-medium text-finno-green hover:underline" onClick={onManage} type="button">Gerenciar</button>
        )}
      </div>
      <ul>
        {balances.map(({ account, balanceCents, changeCents }) => (
          <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2.5 gap-y-0.5 border-t border-finno-line py-2.5" key={account.id}>
            <span className="font-medium">{account.label}</span>
            <span className="num text-right font-semibold">{formatBRL(balanceCents)}</span>
            <span className="text-xs text-finno-muted">
              {[accountKindLabel[account.kind], account.institutionName].filter(Boolean).join(' · ')}
            </span>
            <span
              className={`num text-right text-xs ${
                changeCents > 0 ? 'text-finno-green' : changeCents < 0 ? 'text-finno-red' : 'text-finno-muted'
              }`}
            >
              {changeCents === 0 ? 'Sem variação' : `${formatBRL(changeCents, { signed: true })} no mês`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
