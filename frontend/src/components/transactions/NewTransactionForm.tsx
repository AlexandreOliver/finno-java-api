import { useState, type FormEvent } from 'react';
import { parseAmountToCents, todayISO } from '../../lib/format';
import type { Account, Category, NewTransaction, TransactionType } from '../../types/finance';

type NewTransactionFormProps = {
  accounts: Account[];
  categories: Category[];
  onSubmit: (transaction: NewTransaction) => void;
  /** Data de hoje (YYYY-MM-DD); injetável para testes. */
  today?: string;
};

type Errors = Partial<Record<'amount' | 'description' | 'paidAt', string>>;

export default function NewTransactionForm({ accounts, categories, onSubmit, today = todayISO() }: NewTransactionFormProps) {
  const [type, setType] = useState<TransactionType>('SAIDA');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [paidAt, setPaidAt] = useState(today);
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountCents = parseAmountToCents(amount);
    const nextErrors: Errors = {};

    if (amountCents === null || amountCents <= 0) {
      nextErrors.amount = 'Informe um valor maior que zero, como 49,90.';
    }
    if (!description.trim()) {
      nextErrors.description = 'Descreva a transação.';
    }
    if (!paidAt) {
      nextErrors.paidAt = 'Informe a data.';
    } else if (paidAt > today) {
      nextErrors.paidAt = 'A data não pode estar no futuro.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || amountCents === null) {
      setStatus('');
      return;
    }

    onSubmit({ type, amountCents, description: description.trim(), categoryId, accountId, paidAt });
    setAmount('');
    setDescription('');
    setStatus('Transação registrada.');
  }

  const typeButton = (value: TransactionType, label: string) => {
    const active = type === value;
    const activeClass = value === 'SAIDA' ? 'bg-[#3a1f1c] text-finno-red font-semibold' : 'bg-[#16362a] text-finno-green font-semibold';
    return (
      <button
        aria-pressed={active}
        className={`h-10 rounded-md ${active ? activeClass : 'text-finno-muted hover:text-finno-ink'}`}
        onClick={() => setType(value)}
        type="button"
      >
        {label}
      </button>
    );
  };

  const errorText = (field: keyof Errors) =>
    errors[field] && (
      <span className="-mt-2 block text-xs text-finno-red" id={`${field}-error`}>
        {errors[field]}
      </span>
    );

  return (
    <section aria-labelledby="new-transaction-title" className="panel flex-[1_1_300px] self-start">
      <h2 className="text-sm font-semibold" id="new-transaction-title">Nova transação</h2>
      <form className="mt-3 flex flex-col gap-3" noValidate onSubmit={handleSubmit}>
        <div aria-label="Tipo da transação" className="grid grid-cols-2 gap-1 rounded-lg border border-finno-line bg-finno-field p-1" role="group">
          {typeButton('SAIDA', 'Despesa')}
          {typeButton('ENTRADA', 'Receita')}
        </div>

        <label className="block text-xs text-finno-muted">
          Valor
          <span className="relative mt-1 block">
            <span aria-hidden="true" className="num absolute inset-y-0 left-3 flex items-center text-lg text-finno-muted">R$</span>
            <input
              aria-describedby={errors.amount ? 'amount-error' : undefined}
              aria-invalid={Boolean(errors.amount)}
              className="field num h-14 pl-12 text-2xl font-semibold"
              inputMode="decimal"
              name="amount"
              onChange={event => setAmount(event.target.value)}
              placeholder="0,00"
              value={amount}
            />
          </span>
        </label>
        {errorText('amount')}

        <label className="block text-xs text-finno-muted">
          Descrição
          <input
            aria-describedby={errors.description ? 'description-error' : undefined}
            aria-invalid={Boolean(errors.description)}
            className="field mt-1"
            name="description"
            onChange={event => setDescription(event.target.value)}
            placeholder="Ex.: Mercado"
            value={description}
          />
        </label>
        {errorText('description')}

        <label className="block text-xs text-finno-muted">
          Categoria
          <select className="field mt-1" name="category" onChange={event => setCategoryId(event.target.value)} value={categoryId}>
            {categories.map(category => (
              <option key={category.id} value={category.id}>{category.label}</option>
            ))}
          </select>
        </label>

        <label className="block text-xs text-finno-muted">
          Conta
          <select className="field mt-1" name="account" onChange={event => setAccountId(event.target.value)} value={accountId}>
            {accounts.map(account => (
              <option key={account.id} value={account.id}>{account.label}</option>
            ))}
          </select>
        </label>

        <label className="block text-xs text-finno-muted">
          Data
          <input
            aria-describedby={errors.paidAt ? 'paidAt-error' : undefined}
            aria-invalid={Boolean(errors.paidAt)}
            className="field num mt-1"
            max={today}
            name="paidAt"
            onChange={event => setPaidAt(event.target.value)}
            type="date"
            value={paidAt}
          />
        </label>
        {errorText('paidAt')}

        <button className="mt-1 h-11 rounded-lg bg-finno-green font-bold text-finno-green-ink hover:brightness-110" type="submit">
          Registrar
        </button>
        <p aria-live="polite" className="min-h-4 text-xs text-finno-green">{status}</p>
      </form>
    </section>
  );
}
