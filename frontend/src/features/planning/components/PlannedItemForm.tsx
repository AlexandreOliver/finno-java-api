import { useState, type FormEvent } from 'react';
import { formatBRL, parseAmountToCents } from '../../../shared/lib/format';
import { MAX_INSTALLMENTS, splitInstallments } from '../../../shared/lib/installments';
import type { Account, Category, TransactionType } from '../../finance/model';
import type { PlannedFrequency, PlannedItem, SavePlannedItemInput } from '../model/planned';

type PlannedItemFormProps = {
  accounts: Account[];
  categories: Category[];
  /** Planejado em edição; sem ele, o formulário cria um novo. */
  editing?: PlannedItem | null;
  /** Grava na API. Resolve com uma mensagem de erro, ou vazio quando deu certo. */
  onSubmit: (input: SavePlannedItemInput) => Promise<string>;
  onCancel: () => void;
  /** Data local de hoje (YYYY-MM-DD); injetável para testes. */
  today: string;
};

/** Limite da API: o valor em centavos é um inteiro de 32 bits. */
const MAX_AMOUNT_CENTS = 2_147_483_647;

type Errors = Partial<Record<'amount' | 'description' | 'startsOn' | 'endsOn', string>>;

const frequencies: { value: PlannedFrequency; label: string }[] = [
  { value: 'ONCE', label: 'Uma vez' },
  { value: 'MONTHLY', label: 'Mensal' },
  { value: 'YEARLY', label: 'Anual' },
];

const installmentOptions = Array.from({ length: MAX_INSTALLMENTS }, (_, index) => index + 1);
const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

/**
 * Cria ou edita uma receita ou despesa planejada (ADR 0026), dentro do painel lateral. Uma despesa
 * de uma vez no cartão pode ser parcelada, como uma compra.
 */
export default function PlannedItemForm({ accounts, categories, editing, onSubmit, onCancel, today }: PlannedItemFormProps) {
  const firstCategory = (type: TransactionType) => categories.find(category => category.appliesTo === type)?.id ?? '';
  const [type, setType] = useState<TransactionType>(editing?.type ?? 'SAIDA');
  const [amount, setAmount] = useState(editing ? centsToInput(editing.amountCents) : '');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? firstCategory('SAIDA'));
  const [accountId, setAccountId] = useState(editing?.accountId ?? accounts[0]?.id ?? '');
  const [frequency, setFrequency] = useState<PlannedFrequency>(editing?.frequency ?? 'MONTHLY');
  const [startsOn, setStartsOn] = useState(editing?.startsOn ?? today);
  const [endsOn, setEndsOn] = useState(editing?.endsOn ?? '');
  const [installments, setInstallments] = useState(editing?.installments ?? 1);
  const [includePast, setIncludePast] = useState(editing?.includePast ?? true);
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const visibleCategories = categories.filter(category => category.appliesTo === type);
  const canSplit = type === 'SAIDA' && frequency === 'ONCE'
    && accounts.find(account => account.id === accountId)?.type === 'CREDIT_CARD';
  const effectiveInstallments = canSplit ? installments : 1;

  function changeType(next: TransactionType) {
    setType(next);
    if (categories.find(category => category.id === categoryId)?.appliesTo !== next) {
      setCategoryId(firstCategory(next));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountCents = parseAmountToCents(amount);
    const nextErrors: Errors = {};
    if (amountCents === null || amountCents <= 0 || amountCents > MAX_AMOUNT_CENTS) {
      nextErrors.amount = 'Informe um valor maior que zero, como 49,90.';
    } else if (amountCents < effectiveInstallments) {
      nextErrors.amount = 'Cada parcela precisa ter pelo menos R$ 0,01.';
    }
    if (!description.trim()) {
      nextErrors.description = 'Descreva o planejado.';
    }
    if (!startsOn) {
      nextErrors.startsOn = 'Informe a data.';
    } else if (startsOn < '1970-01-01') {
      nextErrors.startsOn = 'A data deve ser a partir de 1970.';
    }
    if (frequency !== 'ONCE' && endsOn && startsOn && endsOn < startsOn) {
      nextErrors.endsOn = 'A data de fim não pode ser antes do início.';
    }
    setErrors(nextErrors);
    setSubmitError('');
    if (Object.keys(nextErrors).length > 0 || amountCents === null) {
      return;
    }
    if (!accountId || !categoryId) {
      setSubmitError('Escolha uma conta e uma categoria.');
      return;
    }

    setSubmitting(true);
    const error = await onSubmit({
      description: description.trim(),
      type,
      amountCents,
      accountId,
      categoryId,
      frequency,
      startsOn,
      endsOn: frequency === 'ONCE' || !endsOn ? null : endsOn,
      installments: effectiveInstallments,
      includePast,
    });
    setSubmitting(false);
    if (error) {
      setSubmitError(error);
    }
  }

  const errorText = (field: keyof Errors) =>
    errors[field] && <span className="-mt-2 block text-xs text-finno-red" id={`${field}-error`}>{errors[field]}</span>;

  const toggle = 'grid gap-1 rounded-lg border border-finno-line bg-finno-field p-1';
  const option = (active: boolean, activeClass = 'bg-finno-raised font-semibold text-finno-ink') =>
    `h-10 rounded-md text-[13px] ${active ? activeClass : 'text-finno-muted hover:text-finno-ink'}`;

  const split = (() => {
    const cents = parseAmountToCents(amount);
    if (!canSplit || installments <= 1 || cents === null || cents < installments) {
      return null;
    }
    const { first, others } = splitInstallments(cents, installments);
    return first === others
      ? `${installments}x de ${formatBRL(others)}`
      : `1x de ${formatBRL(first)} + ${installments - 1}x de ${formatBRL(others)}`;
  })();

  return (
    <form aria-busy={submitting} className="flex flex-1 flex-col gap-3" noValidate onSubmit={handleSubmit}>
      <div aria-label="Tipo do planejado" className={`${toggle} grid-cols-2`} role="group">
        <button aria-pressed={type === 'SAIDA'} className={option(type === 'SAIDA', 'bg-[#3a1f1c] font-semibold text-finno-red')} onClick={() => changeType('SAIDA')} type="button">
          Despesa
        </button>
        <button aria-pressed={type === 'ENTRADA'} className={option(type === 'ENTRADA', 'bg-[#16362a] font-semibold text-finno-green')} onClick={() => changeType('ENTRADA')} type="button">
          Receita
        </button>
      </div>

      <label className="block text-xs text-finno-muted">
        Valor previsto
        <input
          aria-describedby={errors.amount ? 'amount-error' : undefined}
          aria-invalid={Boolean(errors.amount)}
          className="field num mt-1 h-12 text-lg font-semibold"
          inputMode="decimal"
          name="amount"
          onChange={event => setAmount(event.target.value)}
          placeholder="0,00"
          value={amount}
        />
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
          placeholder={type === 'ENTRADA' ? 'Ex.: Salário' : 'Ex.: Aluguel'}
          value={description}
        />
      </label>
      {errorText('description')}

      <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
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
      </div>

      <div aria-label="Frequência" className={`${toggle} grid-cols-3`} role="group">
        {frequencies.map(entry => (
          <button aria-pressed={frequency === entry.value} className={option(frequency === entry.value)} key={entry.value} onClick={() => setFrequency(entry.value)} type="button">
            {entry.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
        <label className="block text-xs text-finno-muted">
          {frequency === 'ONCE' ? 'Data' : 'A partir de'}
          <input
            aria-describedby={errors.startsOn ? 'startsOn-error' : undefined}
            aria-invalid={Boolean(errors.startsOn)}
            className="field num mt-1"
            min="1970-01-01"
            name="startsOn"
            onChange={event => setStartsOn(event.target.value)}
            type="date"
            value={startsOn}
          />
        </label>
        {frequency !== 'ONCE' && (
          <label className="block text-xs text-finno-muted">
            Até (opcional)
            <input
              aria-describedby={errors.endsOn ? 'endsOn-error' : undefined}
              aria-invalid={Boolean(errors.endsOn)}
              className="field num mt-1"
              min={startsOn || undefined}
              name="endsOn"
              onChange={event => setEndsOn(event.target.value)}
              type="date"
              value={endsOn}
            />
          </label>
        )}
      </div>
      {errorText('startsOn')}
      {errorText('endsOn')}
      <p className="-mt-1 text-[11px] text-finno-muted">
        {frequency === 'MONTHLY' && 'Repete todo mês no dia desta data; em meses mais curtos, no último dia.'}
        {frequency === 'YEARLY' && 'Repete todo ano no dia e no mês desta data.'}
        {frequency === 'ONCE' && 'Acontece só nesta data.'}
        {' '}Um planejado não muda saldo nenhum até ser lançado.
      </p>

      {startsOn && startsOn < today && (
        <div>
          <span className="block text-xs text-finno-muted" id="include-past-label">Datas que já passaram</span>
          <div aria-labelledby="include-past-label" className={`${toggle} mt-1 grid-cols-2`} role="group">
            <button aria-pressed={includePast} className={option(includePast)} onClick={() => setIncludePast(true)} type="button">
              Desde o início
            </button>
            <button aria-pressed={!includePast} className={option(!includePast)} onClick={() => setIncludePast(false)} type="button">
              A partir do cadastro
            </button>
          </div>
          <p className="mt-1 text-[11px] text-finno-muted">
            {includePast
              ? 'As ocorrências desde a data de início aparecem como atrasadas, para lançar o que já foi pago.'
              : 'Só aparecem as ocorrências a partir do dia em que o planejado foi cadastrado.'}
          </p>
        </div>
      )}

      {canSplit && (
        <label className="block text-xs text-finno-muted">
          Parcelas
          <select className="field num mt-1" name="installments" onChange={event => setInstallments(Number(event.target.value))} value={installments}>
            {installmentOptions.map(count => (
              <option key={count} value={count}>{count === 1 ? 'À vista' : `${count}x`}</option>
            ))}
          </select>
          {split && <span className="num mt-1 block text-[11px] text-finno-ink">{split}</span>}
        </label>
      )}

      {submitError && <p className="text-xs text-finno-red" role="alert">{submitError}</p>}
      <div className="mt-auto flex gap-2 pt-2">
        <button className="h-11 flex-1 rounded-lg border border-finno-line text-finno-ink hover:bg-finno-raised" onClick={onCancel} type="button">
          Cancelar
        </button>
        <button
          className="h-11 flex-[2] rounded-lg bg-finno-green font-bold text-finno-green-ink hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={submitting}
          type="submit"
        >
          {submitting ? 'Salvando...' : editing ? 'Salvar alterações' : 'Criar planejado'}
        </button>
      </div>
    </form>
  );
}
