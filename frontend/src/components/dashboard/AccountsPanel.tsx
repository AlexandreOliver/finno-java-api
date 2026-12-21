import { formatBRL } from '../../lib/format';
import type { Account } from '../../types/finance';

type AccountsPanelProps = {
  balances: { account: Account; balanceCents: number; changeCents: number }[];
};

export default function AccountsPanel({ balances }: AccountsPanelProps) {
  return (
    <section className="panel flex-[1_1_300px]">
      <h2 className="mb-3 text-sm font-semibold">Contas</h2>
      <ul>
        {balances.map(({ account, balanceCents, changeCents }) => (
          <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2.5 gap-y-0.5 border-t border-finno-line py-2.5" key={account.id}>
            <span className="font-medium">{account.label}</span>
            <span className="num text-right font-semibold">{formatBRL(balanceCents)}</span>
            <span className="text-xs text-finno-muted">{account.kind}</span>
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
