import { useState, type FormEvent } from 'react';
import { browserTimeZone, nowLocalDateTime } from '../../../shared/lib/dateTime';
import { formatBRL, parseAmountToCents } from '../../../shared/lib/format';
import { isOutsideNetWorth, moneyAccounts, netWorthAccounts, type Account } from '../../accounts/model/account';
import { accountTypeLabel, distinctInstitution, type Category } from '../../finance/model';
import type { SaveTransferInput } from '../model/transfer';

interface TransferFormProps {
  accounts: Account[];
  /** Para a despesa de uma recarga (ADR 0043). */
  categories: Category[];
  isSubmitting: boolean;
  feedback: string;
  feedbackType: 'error' | 'success';
  onSubmit: (input: SaveTransferInput) => Promise<boolean>;
  /** Fecha o painel sem gravar. */
  onCancel: () => void;
  /** Conta de origem sugerida, como a conta em foco na tela de Contas. */
  initialSourceId?: string;
  /** Destino, valor e descrição já preenchidos, como no pagamento de uma fatura (ADR 0025). */
  initialTargetId?: string;
  initialAmountCents?: number;
  initialDescription?: string;
  /** Data e hora local de agora ("YYYY-MM-DDTHH:mm"); injetável para testes. */
  now?: string;
  /** Fuso IANA enviado com a transferência; por padrão, o do navegador. */
  timeZone?: string;
}

/** Limite da API: o valor em centavos é um inteiro de 32 bits. */
const MAX_AMOUNT_CENTS = 2_147_483_647;

function accountOptionLabel(account: Account): string {
  const kind = account.type === 'CASH' ? 'Espécie' : distinctInstitution(account) ?? accountTypeLabel[account.type];
  return `${account.label} (${kind}) · ${formatBRL(account.balanceCents)}`;
}

/**
 * Formulário para mover dinheiro entre locais do usuário, dentro do painel lateral (ADR 0022).
 * Não cria receita nem despesa e não muda o total; só redistribui os saldos (ADR 0007). Para uma conta fora
 * do patrimônio, a transferência é uma recarga: pede a categoria e conta como despesa (ADR 0043).
 */
export default function TransferForm({
  accounts: allAccounts,
  categories,
  isSubmitting,
  feedback,
  feedbackType,
  onSubmit,
  onCancel,
  initialSourceId,
  initialTargetId,
  initialAmountCents,
  initialDescription,
  now = nowLocalDateTime(),
  timeZone = browserTimeZone(),
}: TransferFormProps) {
  const accounts = moneyAccounts(allAccounts);
  /** De uma conta fora do patrimônio o dinheiro não volta. */
  const sources = netWorthAccounts(allAccounts);
  const source = sources.find(account => account.id === initialSourceId) ?? sources[0];
  const [sourceAccountId, setSourceAccountId] = useState(source?.id ?? '');
  const [targetAccountId, setTargetAccountId] = useState(
    accounts.find(account => account.id === initialTargetId && account !== source)?.id
      ?? accounts.find(account => account !== source)?.id
      ?? '',
  );
  const [categoryId, setCategoryId] = useState('');
  const isTopUp = accounts.some(account => account.id === targetAccountId && isOutsideNetWorth(account));
  const [amount, setAmount] = useState(
    initialAmountCents ? (initialAmountCents / 100).toFixed(2).replace('.', ',') : '',
  );
  const [executedAt, setExecutedAt] = useState(now);
  const [description, setDescription] = useState(initialDescription ?? '');
  const [localError, setLocalError] = useState('');

  function validate(amountCents: number | null): string {
    if (sourceAccountId === targetAccountId) {
      return 'Escolha locais de origem e destino diferentes.';
    }
    if (amountCents === null || amountCents <= 0 || amountCents > MAX_AMOUNT_CENTS) {
      return 'Informe um valor positivo, como 150,00.';
    }
    if (isTopUp && !categoryId) {
      return 'Escolha a categoria da despesa.';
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
      ...(isTopUp ? { categoryId } : {}),
    });
    if (saved) {
      setAmount('');
      setDescription('');
    }
  }

  const message = localError || feedback;
  const isError = Boolean(localError) || feedbackType === 'error';

  return (
      <form aria-busy={isSubmitting} className="flex flex-1 flex-col gap-3" noValidate onSubmit={handleSubmit}>
        <label className="block text-xs text-finno-muted">
          Origem
          <select className="field mt-1" onChange={event => setSourceAccountId(event.target.value)} value={sourceAccountId}>
            {sources.map(account => (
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

        {isTopUp && (
          <label className="block text-xs text-finno-muted">
            Categoria da despesa
            <select className="field mt-1" name="category" onChange={event => setCategoryId(event.target.value)} value={categoryId}>
              <option value="">Escolha uma categoria</option>
              {categories.filter(category => category.appliesTo === 'SAIDA').map(category => (
                <option key={category.id} value={category.id}>{category.label}</option>
              ))}
            </select>
            <span className="mt-1 block text-[11px]">Conta como despesa agora. O que você gastar nessa conta não conta de novo.</span>
          </label>
        )}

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

        <p
          aria-live="polite"
          className={`min-h-4 text-xs ${isError ? 'text-finno-red' : 'text-finno-green'}`}
          role={message ? (isError ? 'alert' : 'status') : undefined}
        >
          {message}
        </p>

        <div className="mt-auto flex gap-2 pt-2">
          <button className="h-11 flex-1 rounded-lg border border-finno-line text-finno-ink hover:bg-finno-raised" onClick={onCancel} type="button">
            Cancelar
          </button>
          <button
            className="h-11 flex-[2] rounded-lg bg-finno-green font-bold text-finno-green-ink hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? 'Transferindo...' : 'Transferir'}
          </button>
        </div>
      </form>
  );
}
