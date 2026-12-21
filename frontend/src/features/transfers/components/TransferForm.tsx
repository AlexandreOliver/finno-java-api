import { useState, type FormEvent } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { browserTimeZone, nowLocalDateTime } from '../../../shared/lib/dateTime';
import { formatBRL, parseAmountToCents } from '../../../shared/lib/format';
import type { Account } from '../../accounts/model/account';
import type { SaveTransferInput } from '../model/transfer';

interface TransferFormProps {
  accounts: Account[];
  isSubmitting: boolean;
  feedback: string;
  feedbackType: 'error' | 'success';
  onSubmit: (input: SaveTransferInput) => Promise<boolean>;
  /** Data e hora local de agora ("YYYY-MM-DDTHH:mm"); injetável para testes. */
  now?: string;
  /** Fuso IANA enviado com a transferência; por padrão, o do navegador. */
  timeZone?: string;
}

/** Limite da API: o valor em centavos é um inteiro de 32 bits. */
const MAX_AMOUNT_CENTS = 2_147_483_647;

function accountOptionLabel(account: Account): string {
  const kind = account.type === 'CASH' ? 'Espécie' : account.institutionName ?? 'Banco';
  return `${account.label} (${kind}) · ${formatBRL(account.balanceCents)}`;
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
  now = nowLocalDateTime(),
  timeZone = browserTimeZone(),
}: TransferFormProps) {
  const [sourceAccountId, setSourceAccountId] = useState(accounts[0]?.id ?? '');
  const [targetAccountId, setTargetAccountId] = useState(accounts[1]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [executedAt, setExecutedAt] = useState(now);
  const [description, setDescription] = useState('');
  const [localError, setLocalError] = useState('');

  function validate(amountCents: number | null): string {
    if (sourceAccountId === targetAccountId) {
      return 'Escolha locais de origem e destino diferentes.';
    }
    if (amountCents === null || amountCents <= 0 || amountCents > MAX_AMOUNT_CENTS) {
      return 'Informe um valor positivo, como 150,00.';
    }
    // Mesmo formato dos dois lados, então a comparação de texto respeita a ordem.
    if (!executedAt || executedAt > now) {
      return 'Informe uma data e hora que não estejam no futuro.';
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

    const saved = await onSubmit({
      sourceAccountId,
      targetAccountId,
      amountCents,
      executedAt,
      timeZone,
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

        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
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
            Data e hora da transferência
            <input
              className="field mt-1"
              max={now}
              name="executedAt"
              onChange={event => setExecutedAt(event.target.value)}
              type="datetime-local"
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
