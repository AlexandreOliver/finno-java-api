import { formatBRL } from '../../../shared/lib/format';
import type { Account } from '../model/account';

interface BalanceSummaryProps {
  accounts: Account[];
}

function sumCents(accounts: Account[]): number {
  return accounts.reduce((total, account) => total + account.balanceCents, 0);
}

/**
 * Faixa com o total e como ele está dividido entre bancos, investimentos e espécie, com uma barra de
 * proporção. Transferências mudam a divisão, nunca o total (ADR 0007). Havendo cartões, a fatura
 * devida até o mês corrente entra como dívida e desconta do total (ADR 0025).
 */
export default function BalanceSummary({ accounts }: BalanceSummaryProps) {
  const cash = sumCents(accounts.filter(account => account.type === 'CASH'));
  const bank = sumCents(accounts.filter(account => account.type === 'BANK'));
  const investments = accounts.filter(account => account.type === 'INVESTMENT');
  const invested = sumCents(investments);
  const cards = accounts.filter(account => account.type === 'CREDIT_CARD');
  const card = sumCents(cards);
  // Saldos negativos não ocupam espaço na barra.
  const positive = Math.max(bank, 0) + Math.max(invested, 0) + Math.max(cash, 0);
  const share = (value: number) => (positive === 0 ? 0 : (Math.max(value, 0) / positive) * 100);

  return (
    <section aria-label="Resumo dos saldos" className="panel flex flex-col gap-2.5">
      <dl className="flex flex-wrap items-end gap-x-7 gap-y-2">
        <div>
          <dt className="text-xs text-finno-muted">Em bancos</dt>
          <dd className="num text-lg font-semibold">
            <span aria-hidden="true" className="text-finno-green">● </span>{formatBRL(bank)}
          </dd>
        </div>
        {investments.length > 0 && (
          <div>
            <dt className="text-xs text-finno-muted">Em investimentos</dt>
            <dd className="num text-lg font-semibold">
              <span aria-hidden="true" className="text-finno-blue">● </span>{formatBRL(invested)}
            </dd>
          </div>
        )}
        <div>
          <dt className="text-xs text-finno-muted">Em espécie</dt>
          <dd className="num text-lg font-semibold">
            <span aria-hidden="true" className="text-finno-yellow">● </span>{formatBRL(cash)}
          </dd>
        </div>
        {cards.length > 0 && (
          <div>
            <dt className="text-xs text-finno-muted">No cartão</dt>
            <dd className="num text-lg font-semibold">
              <span aria-hidden="true" className="text-finno-red">● </span>{formatBRL(card)}
            </dd>
          </div>
        )}
        <div className="ml-auto text-right">
          <dt className="text-xs text-finno-muted">Total</dt>
          <dd className="num text-lg font-semibold">{formatBRL(cash + bank + invested + card)}</dd>
        </div>
      </dl>
      {positive > 0 && (
        <div aria-hidden="true" className="flex h-2 overflow-hidden rounded-full">
          <div className="bg-finno-green" style={{ width: `${share(bank)}%` }} />
          <div className="bg-finno-blue" style={{ width: `${share(invested)}%` }} />
          <div className="flex-1 bg-finno-yellow" />
        </div>
      )}
    </section>
  );
}
