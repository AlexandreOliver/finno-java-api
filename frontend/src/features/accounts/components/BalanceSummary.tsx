import { formatBRL } from '../../../shared/lib/format';
import type { Account } from '../model/account';

interface BalanceSummaryProps {
  accounts: Account[];
}

function sumCents(accounts: Account[]): number {
  // A API devolve saldos em reais; soma em centavos para evitar erros de ponto flutuante.
  return accounts.reduce((total, account) => total + Math.round(account.balance * 100), 0);
}

/**
 * Mostra o total e como ele está dividido. Transferências mudam a divisão, nunca o total
 * (ADR 0007). Usa as contas da API (`features/accounts/model`); ainda não está ligado às
 * telas, que por ora usam os dados de exemplo de `features/finance`.
 */
export default function BalanceSummary({ accounts }: BalanceSummaryProps) {
  const cash = sumCents(accounts.filter(account => account.type === 'CASH'));
  const bank = sumCents(accounts.filter(account => account.type === 'BANK'));
  const items = [
    { label: 'Total', value: cash + bank, emphasis: true },
    { label: 'Em espécie', value: cash, emphasis: false },
    { label: 'Em bancos', value: bank, emphasis: false },
  ];

  return (
    <dl aria-label="Resumo dos saldos" className="grid gap-3 sm:grid-cols-3">
      {items.map(item => (
        <div
          className={`panel ${item.emphasis ? 'border-finno-green' : ''}`}
          key={item.label}
        >
          <dt className="text-xs text-finno-muted">{item.label}</dt>
          <dd className={`num mt-1 text-xl font-semibold ${item.emphasis ? 'text-finno-green' : 'text-finno-ink'}`}>
            {formatBRL(item.value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
