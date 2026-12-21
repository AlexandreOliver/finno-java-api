import { useEffect, useState, type FormEvent } from 'react';
import type { Account } from '../../accounts/model/account';
import { currentMonthRange, dateInputValue } from '../../../shared/lib/financeFormat';
import type { SaveTransactionInput, Transaction } from '../model/transaction';

interface TransactionFormProps {
  accounts: Account[];
  transaction?: Transaction;
  isSaving: boolean;
  onCancel: () => void;
  onSubmit: (input: SaveTransactionInput) => Promise<boolean>;
}

export default function TransactionForm({
  accounts,
  transaction,
  isSaving,
  onCancel,
  onSubmit,
}: TransactionFormProps) {
  const [today] = useState(() => currentMonthRange().to);
  const [description, setDescription] = useState(transaction?.description ?? '');
  const [type, setType] = useState<Transaction['type']>(transaction?.type ?? 'SAIDA');
  const [amount, setAmount] = useState(transaction ? String(transaction.amount) : '');
  const [paidAt, setPaidAt] = useState(transaction ? dateInputValue(transaction.paidAt) : today);
  const [accountId, setAccountId] = useState(transaction?.accountId ?? accounts[0]?.id ?? '');
  const [categoryLabel, setCategoryLabel] = useState(transaction?.categoryLabel ?? '');

  useEffect(() => {
    setDescription(transaction?.description ?? '');
    setType(transaction?.type ?? 'SAIDA');
    setAmount(transaction ? String(transaction.amount) : '');
    setPaidAt(transaction ? dateInputValue(transaction.paidAt) : today);
    setAccountId(transaction?.accountId ?? accounts[0]?.id ?? '');
    setCategoryLabel(transaction?.categoryLabel ?? '');
  }, [accounts, today, transaction]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onSubmit({
      description,
      type,
      amount: Number(amount.replace(',', '.')),
      paidAt,
      accountId,
      categoryLabel,
    });
  }

  return (
    <form
      aria-busy={isSaving}
      aria-label={transaction ? 'Editar movimentação' : 'Nova movimentação'}
      className="mt-5 grid gap-4 rounded-lg border border-finno-border bg-finno-canvas p-4 sm:grid-cols-2 sm:p-5"
      onSubmit={handleSubmit}
    >
      <label className="text-sm font-semibold">
        Descrição
        <input
          autoComplete="off"
          className="mt-2 h-11 w-full rounded-md border border-finno-border bg-white px-3 text-base font-normal"
          maxLength={200}
          onChange={event => setDescription(event.target.value)}
          required
          value={description}
        />
      </label>

      <label className="text-sm font-semibold">
        Tipo
        <select
          className="mt-2 h-11 w-full rounded-md border border-finno-border bg-white px-3 text-base font-normal"
          onChange={event => setType(event.target.value as Transaction['type'])}
          value={type}
        >
          <option value="SAIDA">Despesa</option>
          <option value="ENTRADA">Receita</option>
        </select>
      </label>

      <label className="text-sm font-semibold">
        Valor
        <input
          className="mt-2 h-11 w-full rounded-md border border-finno-border bg-white px-3 text-base font-normal"
          max="21474836.47"
          min="0.01"
          onChange={event => setAmount(event.target.value)}
          required
          step="0.01"
          type="number"
          value={amount}
        />
      </label>

      <label className="text-sm font-semibold">
        Data
        <input
          className="mt-2 h-11 w-full rounded-md border border-finno-border bg-white px-3 text-base font-normal"
          max={today}
          onChange={event => setPaidAt(event.target.value)}
          required
          type="date"
          value={paidAt}
        />
      </label>

      <label className="text-sm font-semibold">
        Carteira ou conta
        <select
          aria-label="Carteira"
          className="mt-2 h-11 w-full rounded-md border border-finno-border bg-white px-3 text-base font-normal"
          onChange={event => setAccountId(event.target.value)}
          required
          value={accountId}
        >
          {accounts.map(account => (
            <option key={account.id} value={account.id}>
              {account.label}{account.type === 'BANK' && account.institutionName ? ` · ${account.institutionName}` : ''}
            </option>
          ))}
        </select>
      </label>

      <label className="text-sm font-semibold">
        Categoria
        <input
          autoComplete="off"
          className="mt-2 h-11 w-full rounded-md border border-finno-border bg-white px-3 text-base font-normal"
          maxLength={50}
          minLength={2}
          onChange={event => setCategoryLabel(event.target.value)}
          required
          value={categoryLabel}
        />
      </label>

      <div className="flex items-center justify-end gap-3 sm:col-span-2">
        <button
          className="h-11 rounded-md border border-finno-border bg-white px-5 text-sm font-bold text-finno-muted hover:bg-finno-canvas"
          onClick={onCancel}
          type="button"
        >
          Cancelar
        </button>
        <button
          className="h-11 rounded-md bg-finno-green px-5 text-sm font-bold text-white transition-colors hover:bg-finno-green-deep disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isSaving || accounts.length === 0}
          type="submit"
        >
          {isSaving ? 'Salvando...' : transaction ? 'Salvar alterações' : 'Salvar movimentação'}
        </button>
      </div>
    </form>
  );
}
