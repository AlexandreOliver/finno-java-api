import { formatBRL } from '../../../shared/lib/format';
import { isOutsideAvailable, isOutsideNetWorth, splitBalance, type Account } from '../model/account';

interface BalanceSummaryProps {
  accounts: Account[];
}

function sumCents(accounts: Account[]): number {
  return accounts.reduce((total, account) => total + account.balanceCents, 0);
}

/**
 * Com reserva ou investimentos à parte, a faixa mostra as partes do patrimônio (ADRs 0037 e 0041) e, em
 * letra menor, onde o dinheiro está.
 */
function DividedSummary({ accounts, types }: BalanceSummaryProps & { types: { label: string; cents: number }[] }) {
  const balance = splitBalance(accounts);
  const parts = [
    { label: 'Disponível', cents: balance.availableCents, dot: 'text-finno-green', bar: 'bg-finno-green' },
    { label: 'Reserva', cents: balance.reserveCents, dot: 'text-finno-yellow', bar: 'bg-finno-yellow' },
    { label: 'Investido', cents: balance.investedCents, dot: 'text-finno-blue', bar: 'bg-finno-blue' },
    ...(balance.receivableCents !== 0
      ? [{ label: 'A receber', cents: balance.receivableCents, dot: 'text-finno-muted', bar: 'bg-finno-muted' }]
      : []),
  ];
  const positive = parts.reduce((total, part) => total + Math.max(part.cents, 0), 0);

  return (
    <section aria-label="Resumo dos saldos" className="panel flex flex-col gap-2.5">
      <dl className="flex flex-wrap items-end gap-x-7 gap-y-2">
        {parts.map((part, index) => (
          <div key={part.label}>
            <dt className="text-xs text-finno-muted">{part.label}</dt>
            <dd className={`num font-semibold ${index === 0 ? 'text-[22px] leading-7' : 'text-lg'} ${part.cents < 0 ? 'text-finno-red' : ''}`}>
              <span aria-hidden="true" className={part.dot}>● </span>{formatBRL(part.cents)}
            </dd>
          </div>
        ))}
        <div className="sm:ml-auto sm:text-right">
          <dt className="text-xs text-finno-muted">Patrimônio</dt>
          <dd className="num text-lg font-semibold">{formatBRL(balance.totalCents)}</dd>
        </div>
      </dl>
      {positive > 0 && (
        <div aria-hidden="true" className="flex h-2 overflow-hidden rounded-full">
          {parts.map(part => (
            <div className={part.bar} key={part.label} style={{ width: `${(Math.max(part.cents, 0) / positive) * 100}%` }} />
          ))}
        </div>
      )}
      <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
        {types.map(type => (
          <div className="flex gap-1.5" key={type.label}>
            <dt className="text-finno-muted">{type.label}</dt>
            <dd className="num">{formatBRL(type.cents)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/**
 * Faixa com o total e como ele está dividido entre bancos, investimentos e espécie, com uma barra de
 * proporção. Transferências mudam a divisão, nunca o total (ADR 0007). Havendo cartões, a fatura
 * devida até o mês corrente entra como dívida e desconta do total (ADR 0025). As contas fora do patrimônio
 * não entram (ADR 0043).
 */
export default function BalanceSummary({ accounts: allAccounts }: BalanceSummaryProps) {
  const accounts = allAccounts.filter(account => !isOutsideNetWorth(account));
  const cash = sumCents(accounts.filter(account => account.type === 'CASH'));
  const bank = sumCents(accounts.filter(account => account.type === 'BANK'));
  const pots = accounts.filter(account => account.type === 'POT');
  const investments = accounts.filter(account => account.type === 'INVESTMENT');
  const invested = sumCents(investments);
  const cards = accounts.filter(account => account.type === 'CREDIT_CARD');
  const card = sumCents(cards);
  // Saldos negativos não ocupam espaço na barra.
  const positive = Math.max(bank, 0) + Math.max(invested, 0) + Math.max(cash, 0);
  const share = (value: number) => (positive === 0 ? 0 : (Math.max(value, 0) / positive) * 100);

  if (accounts.some(isOutsideAvailable)) {
    return <DividedSummary accounts={accounts} types={[
      { label: 'Em bancos', cents: bank },
      ...(investments.length > 0 ? [{ label: 'Em investimentos', cents: invested }] : []),
      { label: 'Em espécie', cents: cash },
      ...(pots.length > 0 ? [{ label: 'Em caixinhas', cents: sumCents(pots) }] : []),
      ...(cards.length > 0 ? [{ label: 'No cartão', cents: card }] : []),
    ]} />;
  }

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
