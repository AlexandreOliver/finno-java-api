import { useEffect, useRef, useState, type FormEvent } from 'react';
import { parseAmountToCents, todayISO } from '../../../shared/lib/format';
import type { Account, Category, Transaction, TransactionInput, TransactionType } from '../../finance/model';

type TransactionFormProps = {
  accounts: Account[];
  categories: Category[];
  onSubmit: (input: TransactionInput) => void;
  /** Transação em edição; sem ela, o formulário cria uma nova. */
  editing?: Transaction | null;
  onCancelEdit?: () => void;
  /** Data de hoje (YYYY-MM-DD); injetável para testes. */
  today?: string;
};

type Errors = Partial<Record<'amount' | 'description' | 'paidAt', string>>;

const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

export default function TransactionForm({ accounts, categories, onSubmit, editing, onCancelEdit, today = todayISO() }: TransactionFormProps) {
  const firstCategory = (type: TransactionType) => categories.find(category => category.appliesTo === type)?.id ?? '';
  const [type, setType] = useState<TransactionType>(editing?.type ?? 'SAIDA');
  const [amount, setAmount] = useState(editing ? centsToInput(editing.amountCents) : '');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? firstCategory('SAIDA'));
  const [accountId, setAccountId] = useState(editing?.accountId ?? accounts[0]?.id ?? '');
  const [paidAt, setPaidAt] = useState(editing?.paidAt ?? today);
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState('');
  const visibleCategories = categories.filter(category => category.appliesTo === type);
  const sectionRef = useRef<HTMLElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  // Ao abrir uma edição, leva o formulário à vista (no celular ele fica abaixo da tabela).
  useEffect(() => {
    if (editing) {
      sectionRef.current?.scrollIntoView?.({ block: 'start' });
      amountRef.current?.focus({ preventScroll: true });
    }
  }, [editing]);

  function changeType(next: TransactionType) {
    setType(next);
    if (categories.find(category => category.id === categoryId)?.appliesTo !== next) {
      setCategoryId(firstCategory(next));
    }
  }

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
    if (!editing) {
      setAmount('');
      setDescription('');
    }
    setStatus(editing ? 'Transação atualizada.' : 'Transação registrada.');
  }

  const typeButton = (value: TransactionType, label: string) => {
    const active = type === value;
    const activeClass = value === 'SAIDA' ? 'bg-[#3a1f1c] font-semibold text-finno-red' : 'bg-[#16362a] font-semibold text-finno-green';
    return (
      <button
        aria-pressed={active}
        className={`h-10 rounded-md ${active ? activeClass : 'text-finno-muted hover:text-finno-ink'}`}
        onClick={() => changeType(value)}
        type="button"
      >
        {label}
      </button>
    );
  };

  const errorText = (field: keyof Errors) =>
    errors[field] && (
      <span className="-mt-2 block text-xs text-finno-red" id={`${field}-error`}>{errors[field]}</span>
    );

  const title = editing ? 'Editar transação' : 'Nova transação';

  return (
    <section aria-labelledby="transaction-form-title" className="panel flex-[1_1_300px] scroll-mt-4 self-start" ref={sectionRef}>
      <h2 className="text-sm font-semibold" id="transaction-form-title">{title}</h2>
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
              ref={amountRef}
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
            maxLength={200}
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
            {visibleCategories.map(category => (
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

        <div className="mt-1 flex gap-2">
          <button className="h-11 flex-1 rounded-lg bg-finno-green font-bold text-finno-green-ink hover:brightness-110" type="submit">
            {editing ? 'Salvar alterações' : 'Registrar'}
          </button>
          {editing && (
            <button className="h-11 rounded-lg border border-finno-line px-4 text-finno-muted hover:text-finno-ink" onClick={onCancelEdit} type="button">
              Cancelar
            </button>
          )}
        </div>
        <p aria-live="polite" className="min-h-4 text-xs text-finno-green">{status}</p>
      </form>
    </section>
  );
}
