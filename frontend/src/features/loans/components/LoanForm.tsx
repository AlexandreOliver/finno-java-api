import { useState, type FormEvent } from 'react';
import { browserTimeZone, nowLocalDateTime } from '../../../shared/lib/dateTime';
import { formatBRL, parseAmountToCents } from '../../../shared/lib/format';
import { useAsync } from '../../../shared/lib/useAsync';
import { netWorthAccounts, type Account } from '../../accounts/model/account';
import { fetchLoans } from '../api/loansApi';
import { peopleOf, type SaveLoanInput } from '../model/loan';
import FormFooter from './FormFooter';

type LoanFormProps = {
  accounts: Account[];
  /** Conta sugerida, como a que está em foco. */
  initialAccountId?: string;
  /** Grava na API. Resolve com uma mensagem de erro, ou vazio quando deu certo. */
  onSubmit: (input: SaveLoanInput) => Promise<string>;
  onCancel: () => void;
  now?: string;
  timeZone?: string;
};

/** Dinheiro que sai de uma conta para outra pessoa (ADR 0041). O campo do nome sugere quem já recebeu antes. */
export default function LoanForm({
  accounts: allAccounts, initialAccountId, onSubmit, onCancel, now = nowLocalDateTime(), timeZone = browserTimeZone(),
}: LoanFormProps) {
  const accounts = netWorthAccounts(allAccounts);
  // Sem a lista, o formulário continua servindo: só não sugere nomes.
  const people = peopleOf(useAsync(fetchLoans, []).data ?? []);
  const [person, setPerson] = useState('');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState((accounts.find(account => account.id === initialAccountId) ?? accounts[0])?.id ?? '');
  const [lentAt, setLentAt] = useState(now);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountCents = parseAmountToCents(amount);
    if (!person.trim()) {
      setError('Informe para quem você emprestou.');
      return;
    }
    if (amountCents === null || amountCents <= 0) {
      setError('Informe um valor positivo, como 10,00.');
      return;
    }
    if (!lentAt || lentAt > now) {
      setError('Informe uma data e hora que não estejam no futuro.');
      return;
    }
    setSubmitting(true);
    setError('');
    const message = await onSubmit({
      accountId, amountCents, lentAt, timeZone, person: person.trim(), description: description.trim() || null,
    });
    setSubmitting(false);
    setError(message);
  }

  return (
    <form aria-busy={submitting} aria-label="Emprestar dinheiro" className="flex flex-1 flex-col gap-3" noValidate onSubmit={handleSubmit}>
      <label className="block text-xs text-finno-muted">
        Para quem
        <input
          autoComplete="off" className="field mt-1" list="loan-people" maxLength={100}
          onChange={event => setPerson(event.target.value)} placeholder="Ex.: João" value={person}
        />
      </label>
      <datalist id="loan-people">
        {people.map(name => <option key={name} value={name} />)}
      </datalist>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
        <label className="block text-xs text-finno-muted">
          Valor emprestado
          <input className="field num mt-1" inputMode="decimal" onChange={event => setAmount(event.target.value)} placeholder="0,00" value={amount} />
        </label>
        <label className="block text-xs text-finno-muted">
          Data e hora
          <input className="field mt-1" max={now} onChange={event => setLentAt(event.target.value)} type="datetime-local" value={lentAt} />
        </label>
      </div>
      <label className="block text-xs text-finno-muted">
        Saiu de
        <select className="field mt-1" onChange={event => setAccountId(event.target.value)} value={accountId}>
          {accounts.map(account => (
            <option key={account.id} value={account.id}>{account.label} · {formatBRL(account.balanceCents)}</option>
          ))}
        </select>
      </label>
      <label className="block text-xs text-finno-muted">
        Observação (opcional)
        <input
          className="field mt-1" maxLength={200} onChange={event => setDescription(event.target.value)}
          placeholder="Ex.: Almoço de sexta" value={description}
        />
      </label>
      <FormFooter error={error} label="Emprestar" onCancel={onCancel} submitting={submitting} />
    </form>
  );
}
