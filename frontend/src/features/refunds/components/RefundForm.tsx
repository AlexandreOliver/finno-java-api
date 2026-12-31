import { useState, type FormEvent } from 'react';
import { browserTimeZone, nowLocalDateTime } from '../../../shared/lib/dateTime';
import { formatBRL, parseAmountToCents } from '../../../shared/lib/format';
import { netWorthAccounts, type Account } from '../../accounts/model/account';
import FormFooter from '../../loans/components/FormFooter';
import { refundableCents, type Movement } from '../../movements/model/movement';
import { createRefund, expectRefund } from '../api/refundsApi';

type RefundFormProps = {
  /** A compra no cartão, ou uma parcela dela. */
  purchase: Movement;
  /** O dinheiro já entrou, ou ainda é esperado. */
  kind: 'receive' | 'expect';
  accounts: Account[];
  /** Executa a gravação. Resolve com uma mensagem de erro, ou vazio quando deu certo. */
  onSubmit: (write: () => Promise<void>) => Promise<string>;
  onCancel: () => void;
  now?: string;
  timeZone?: string;
};

/** Reembolso recebido ou esperado, total ou parcial, de uma compra no cartão (ADR 0042). */
export default function RefundForm({
  purchase, kind, accounts: allAccounts, onSubmit, onCancel, now = nowLocalDateTime(), timeZone = browserTimeZone(),
}: RefundFormProps) {
  const accounts = netWorthAccounts(allAccounts);
  const receiving = kind === 'receive';
  const total = purchase.installment?.totalAmountCents ?? purchase.amountCents;
  const purchasedAt = purchase.installment?.purchasedAt ?? purchase.occurredAt;
  const refundable = refundableCents(purchase);
  const [amount, setAmount] = useState(((purchase.awaitingRefundCents || refundable) / 100).toFixed(2).replace('.', ','));
  const [accountId, setAccountId] = useState(purchase.accountId ?? '');
  const [receivedAt, setReceivedAt] = useState(now);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountCents = parseAmountToCents(amount);
    if (amountCents === null || amountCents <= 0 || amountCents > refundable) {
      setError(`Informe um valor de até ${formatBRL(refundable)}.`);
      return;
    }
    if (receiving && (!receivedAt || receivedAt > now || receivedAt < purchasedAt)) {
      setError('Informe uma data entre a da compra e agora.');
      return;
    }
    setSubmitting(true);
    setError('');
    const message = await onSubmit(() => (receiving
      ? createRefund(purchase.id, { accountId, amountCents, receivedAt, timeZone })
      : expectRefund(purchase.id, amountCents)));
    setSubmitting(false);
    setError(message);
  }

  return (
    <form aria-busy={submitting} aria-label={receiving ? 'Reembolso' : 'Aguardar reembolso'} className="flex flex-1 flex-col gap-3" noValidate onSubmit={handleSubmit}>
      <div className="rounded-lg border border-finno-line bg-finno-field px-3 py-2.5">
        <p className="text-sm font-semibold">{purchase.description}</p>
        <p className="num mt-0.5 text-xs text-finno-muted">
          {formatBRL(total)}
          {purchase.installment && ` em ${purchase.installment.count}x`}
          {refundable < total && ` · ${formatBRL(total - refundable)} já reembolsados`}
        </p>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
        <label className="block text-xs text-finno-muted">
          {receiving ? 'Valor reembolsado' : 'Valor esperado'}
          <input className="field num mt-1" inputMode="decimal" onChange={event => setAmount(event.target.value)} value={amount} />
        </label>
        {receiving && (
          <label className="block text-xs text-finno-muted">
            Data e hora
            <input className="field mt-1" max={now} min={purchasedAt} onChange={event => setReceivedAt(event.target.value)} type="datetime-local" value={receivedAt} />
          </label>
        )}
      </div>
      {receiving && (
        <label className="block text-xs text-finno-muted">
          Entrou em
          <select className="field mt-1" onChange={event => setAccountId(event.target.value)} value={accountId}>
            {accounts.map(account => (
              <option key={account.id} value={account.id}>{account.type === 'CREDIT_CARD' ? `Fatura do cartão ${account.label}` : account.label}</option>
            ))}
          </select>
        </label>
      )}
      <FormFooter error={error} label={receiving ? 'Registrar reembolso' : 'Aguardar reembolso'} onCancel={onCancel} submitting={submitting} />
    </form>
  );
}
