import { useState, type FormEvent } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { formatBRL, parseAmountToCents, todayISO } from '../../../shared/lib/format';
import type { Account } from '../../accounts/model/account';
import type { SaveTransferInput } from '../model/transfer';

interface TransferFormProps {
  accounts: Account[];
  isSubmitting: boolean;
  feedback: string;
  feedbackType: 'error' | 'success';
  onSubmit: (input: SaveTransferInput) => Promise<boolean>;
  /** Data de hoje (YYYY-MM-DD); injetável para testes. */
  today?: string;
}

/** Limite do backend: o valor é gravado em centavos num inteiro de 32 bits. */
const MAX_AMOUNT_CENTS = 2_147_483_647;

function accountOptionLabel(account: Account): string {
  const kind = account.type === 'CASH' ? 'Espécie' : account.institutionName ?? 'Banco';
  return `${account.label} (${kind}) · ${formatBRL(Math.round(account.balance * 100))}`;
}

/**
 * Formulário para mover dinheiro entre locais do usuário. Não cria receita nem despesa
 * e não muda o total; só redistribui os saldos (ADR 0007).
 */
export default function TransferForm({
  accounts,
  isSubmitting,
  feedback,
  feedbackType,
  onSubmit,
  today = todayISO(),
}: TransferFormProps) {
  const [sourceAccountId, setSourceAccountId] = useState(accounts[0]?.id ?? '');
  const [targetAccountId, setTargetAccountId] = useState(accounts[1]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [executedAt, setExecutedAt] = useState(today);
  const [description, setDescription] = useState('');
  const [localError, setLocalError] = useState('');

  function validate(amountCents: number | null): string {
    if (sourceAccountId === targetAccountId) {
      return 'Escolha locais de origem e destino diferentes.';
    }
    if (amountCents === null || amountCents <= 0 || amountCents > MAX_AMOUNT_CENTS) {
      return 'Informe um valor positivo, como 150,00.';
    }
    if (!executedAt || executedAt > today) {
      return 'Informe uma data que não esteja no futuro.';
    }
    return '';
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountCents = parseAmountToCents(amount);
    const error = validate(amountCents);
    setLocalError(error);
    if (error || amountCents === null) {
      return;
    }

    // A API recebe o valor em reais, com até duas casas decimais.
    const saved = await onSubmit({
      sourceAccountId,
      targetAccountId,
      amount: amountCents / 100,
      executedAt,
      description: description.trim() || null,
    });
    if (saved) {
      setAmount('');
      setDescription('');
    }
  }

  const message = localError || feedback;
  const isError = Boolean(localError) || feedbackType === 'error';

  return (
    <section aria-labelledby="transfer-form-title" className="panel self-start">
      <div className="flex items-center gap-3">
        <span className="grid size-9 place-items-center rounded-lg bg-finno-raised text-finno-green">
          <ArrowLeftRight aria-hidden="true" size={18} />
        </span>
        <div>
          <h2 className="text-sm font-semibold" id="transfer-form-title">Transferir entre locais</h2>
          <p className="mt-0.5 text-xs text-finno-muted">Saques, depósitos e trocas entre contas não mudam o seu total.</p>
        </div>
      </div>

      <form aria-busy={isSubmitting} className="mt-3 flex flex-col gap-3" noValidate onSubmit={handleSubmit}>
        <label className="block text-xs text-finno-muted">
          Origem
          <select className="field mt-1" onChange={event => setSourceAccountId(event.target.value)} value={sourceAccountId}>
            {accounts.map(account => (
              <option key={account.id} value={account.id}>{accountOptionLabel(account)}</option>
            ))}
          </select>
        </label>

        <label className="block text-xs text-finno-muted">
          Destino
          <select className="field mt-1" onChange={event => setTargetAccountId(event.target.value)} value={targetAccountId}>
            {accounts.map(account => (
              <option key={account.id} value={account.id}>{accountOptionLabel(account)}</option>
            ))}
          </select>
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs text-finno-muted">
            Valor transferido
            <input
              className="field num mt-1"
              inputMode="decimal"
              name="amount"
              onChange={event => setAmount(event.target.value)}
              placeholder="0,00"
              value={amount}
            />
          </label>

          <label className="block text-xs text-finno-muted">
            Data da transferência
            <input
              className="field mt-1"
              max={today}
              name="executedAt"
              onChange={event => setExecutedAt(event.target.value)}
              type="date"
              value={executedAt}
            />
          </label>
        </div>

        <label className="block text-xs text-finno-muted">
          Observação (opcional)
          <input
            className="field mt-1"
            maxLength={200}
            name="description"
            onChange={event => setDescription(event.target.value)}
            placeholder="Ex.: Saque no caixa eletrônico"
            value={description}
          />
        </label>

        <button
          className="mt-1 h-11 rounded-lg bg-finno-green font-bold text-finno-green-ink hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? 'Transferindo...' : 'Transferir'}
        </button>
      </form>

      <p
        aria-live="polite"
        className={`mt-2 min-h-4 text-xs ${isError ? 'text-finno-red' : 'text-finno-green'}`}
        role={message ? (isError ? 'alert' : 'status') : undefined}
      >
        {message}
      </p>
    </section>
  );
}
