import { useState, type FormEvent } from 'react';
import { browserTimeZone, nowLocalDateTime } from '../../../shared/lib/dateTime';
import { formatBRL, parseAmountToCents } from '../../../shared/lib/format';
import { netWorthAccounts, type Account } from '../../accounts/model/account';
import type { Category } from '../../finance/model';
import { repayLoan, writeOffLoan } from '../api/loansApi';
import type { Loan } from '../model/loan';
import FormFooter from './FormFooter';

type SettleLoanFormProps = {
  loan: Loan;
  /** O dinheiro voltou, ou não vai voltar e vira despesa. */
  kind: 'repay' | 'writeOff';
  accounts: Account[];
  categories: Category[];
  /** Executa a gravação. Resolve com uma mensagem de erro, ou vazio quando deu certo. */
  onSubmit: (write: () => Promise<void>) => Promise<string>;
  onCancel: () => void;
  now?: string;
  timeZone?: string;
};

/** Devolução ou baixa, total ou parcial, de um empréstimo (ADR 0041). Sugere tudo o que falta. */
export default function SettleLoanForm({
  loan, kind, accounts: allAccounts, categories, onSubmit, onCancel, now = nowLocalDateTime(), timeZone = browserTimeZone(),
}: SettleLoanFormProps) {
  const accounts = netWorthAccounts(allAccounts);
  const expenses = categories.filter(category => category.appliesTo === 'SAIDA');
  const repaying = kind === 'repay';
  const [amount, setAmount] = useState((loan.outstandingCents / 100).toFixed(2).replace('.', ','));
  const [accountId, setAccountId] = useState((accounts.find(account => account.id === loan.accountId) ?? accounts[0])?.id ?? '');
  const [categoryId, setCategoryId] = useState((expenses.find(category => category.label === 'Outros') ?? expenses[0])?.id ?? '');
  const [occurredAt, setOccurredAt] = useState(now);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountCents = parseAmountToCents(amount);
    if (amountCents === null || amountCents <= 0 || amountCents > loan.outstandingCents) {
      setError(`Informe um valor de até ${formatBRL(loan.outstandingCents)}, que é o que falta deste empréstimo.`);
      return;
    }
    if (!occurredAt || occurredAt > now || occurredAt < loan.lentAt) {
      setError('Informe uma data entre a do empréstimo e agora.');
      return;
    }
    setSubmitting(true);
    setError('');
    const message = await onSubmit(() => (repaying
      ? repayLoan(loan.id, { accountId, amountCents, receivedAt: occurredAt, timeZone })
      : writeOffLoan(loan.id, { categoryId, amountCents, writtenOffAt: occurredAt, timeZone })));
    setSubmitting(false);
    setError(message);
  }

  return (
    <form aria-busy={submitting} aria-label={repaying ? 'Recebi de volta' : 'Não vou receber'} className="flex flex-1 flex-col gap-3" noValidate onSubmit={handleSubmit}>
      <div className="rounded-lg border border-finno-line bg-finno-field px-3 py-2.5">
        <p className="text-sm font-semibold">{loan.person}</p>
        <p className="num mt-0.5 text-xs text-finno-muted">Faltam {formatBRL(loan.outstandingCents)} de {formatBRL(loan.amountCents)}</p>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
        <label className="block text-xs text-finno-muted">
          {repaying ? 'Valor recebido' : 'Valor que não volta'}
          <input className="field num mt-1" inputMode="decimal" onChange={event => setAmount(event.target.value)} value={amount} />
        </label>
        <label className="block text-xs text-finno-muted">
          Data e hora
          <input className="field mt-1" max={now} min={loan.lentAt} onChange={event => setOccurredAt(event.target.value)} type="datetime-local" value={occurredAt} />
        </label>
      </div>
      {repaying ? (
        <label className="block text-xs text-finno-muted">
          Entrou em
          <select className="field mt-1" onChange={event => setAccountId(event.target.value)} value={accountId}>
            {accounts.map(account => <option key={account.id} value={account.id}>{account.label}</option>)}
          </select>
        </label>
      ) : (
        <label className="block text-xs text-finno-muted">
          Categoria da despesa
          <select className="field mt-1" onChange={event => setCategoryId(event.target.value)} value={categoryId}>
            {expenses.map(category => <option key={category.id} value={category.id}>{category.label}</option>)}
          </select>
        </label>
      )}
      <FormFooter error={error} label={repaying ? 'Registrar devolução' : 'Registrar como despesa'} onCancel={onCancel} submitting={submitting} />
    </form>
  );
}
