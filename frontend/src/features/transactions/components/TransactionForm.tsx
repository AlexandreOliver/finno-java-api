import { useState, type FormEvent } from 'react';
import { browserTimeZone, nowLocalDateTime } from '../../../shared/lib/dateTime';
import { formatBRL, parseAmountToCents } from '../../../shared/lib/format';
import { MAX_INSTALLMENTS, splitInstallments } from '../../../shared/lib/installments';
import { isOutsideNetWorth, moneyAccounts, netWorthAccounts } from '../../accounts/model/account';
import type { Account, Category, SaveTransactionInput, Transaction, TransactionType } from '../../finance/model';

type TransactionFormProps = {
  accounts: Account[];
  categories: Category[];
  /** Grava na API. Resolve com uma mensagem de erro, ou vazio quando deu certo. */
  onSubmit: (input: SaveTransactionInput) => Promise<string>;
  /** Transação em edição; sem ela, o formulário cria uma nova. */
  editing?: Transaction | null;
  /** Valores iniciais de uma transação nova, como ao lançar um planejado (ADR 0026). */
  initial?: Partial<SaveTransactionInput>;
  /** Texto do botão de gravar de uma transação nova. */
  submitLabel?: string;
  /** Fecha o painel sem gravar. */
  onCancel: () => void;
  /** Leva à tela de categorias, para criar uma que falte. */
  onManageCategories?: () => void;
  /** Data e hora local de agora ("YYYY-MM-DDTHH:mm"); injetável para testes. */
  now?: string;
  /** Fuso IANA enviado com transações novas; por padrão, o do navegador (ADR 0011). */
  timeZone?: string;
};

/** Limite da API: o valor em centavos é um inteiro de 32 bits. */
const MAX_AMOUNT_CENTS = 2_147_483_647;

type Errors = Partial<Record<'amount' | 'description' | 'paidAt', string>>;

const installmentOptions = Array.from({ length: MAX_INSTALLMENTS }, (_, index) => index + 1);

const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

export default function TransactionForm({
  accounts: allAccounts,
  categories,
  onSubmit,
  editing,
  initial,
  submitLabel = 'Registrar',
  onCancel,
  onManageCategories,
  now = nowLocalDateTime(),
  timeZone = browserTimeZone(),
}: TransactionFormProps) {
  const firstCategory = (type: TransactionType) => categories.find(category => category.appliesTo === type)?.id ?? '';
  const start = editing ?? initial;
  const startType = start?.type ?? 'SAIDA';
  // Fora do patrimônio, o dinheiro só entra por transferência (ADR 0043).
  const accountsFor = (kind: TransactionType) => (kind === 'ENTRADA' ? netWorthAccounts(allAccounts) : moneyAccounts(allAccounts));
  const [type, setType] = useState<TransactionType>(startType);
  const [amount, setAmount] = useState(start?.amountCents ? centsToInput(start.amountCents) : '');
  const [description, setDescription] = useState(start?.description ?? '');
  const [categoryId, setCategoryId] = useState(start?.categoryId ?? firstCategory(startType));
  const [chosenAccountId, setAccountId] = useState(start?.accountId ?? accountsFor(startType)[0]?.id ?? '');
  const [paidAt, setPaidAt] = useState(start?.paidAt ?? now);
  const [installments, setInstallments] = useState(start?.installments ?? 1);
  const accounts = accountsFor(type);
  // A conta que não aceita o tipo fica sem escolha, em vez de trocar por outra sem avisar.
  const accountId = accounts.some(account => account.id === chosenAccountId) ? chosenAccountId : '';
  const refusedAccount = accountId ? undefined : allAccounts.find(account => account.id === chosenAccountId && isOutsideNetWorth(account));
  // Parcelar só vale para despesa no cartão; em outra conta ou tipo, a compra é à vista.
  const canSplit = type === 'SAIDA' && accounts.find(account => account.id === accountId)?.type === 'CREDIT_CARD';
  const effectiveInstallments = canSplit ? installments : 1;
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const visibleCategories = categories.filter(category => category.appliesTo === type);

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
      nextErrors.description = 'Descreva a transação.';
    }
    // Mesmo formato dos dois lados, então a comparação de texto respeita a ordem.
    if (!paidAt) {
      nextErrors.paidAt = 'Informe a data e a hora.';
    } else if (paidAt > now) {
      nextErrors.paidAt = 'A data não pode estar no futuro.';
    }

    setErrors(nextErrors);
    setSubmitError('');
    if (Object.keys(nextErrors).length > 0 || amountCents === null) {
      setStatus('');
      return;
    }
    if (!accountId || !categoryId) {
      setSubmitError('Escolha uma conta e uma categoria.');
      return;
    }

    setSubmitting(true);
    setStatus('');
    const error = await onSubmit({
      type,
      amountCents,
      description: description.trim(),
      categoryId,
      accountId,
      paidAt,
      // Na edição, a hora continua no fuso em que a transação foi registrada.
      timeZone: editing?.timeZone ?? timeZone,
      installments: effectiveInstallments,
    });
    setSubmitting(false);
    if (error) {
      setSubmitError(error);
      return;
    }
    if (!editing) {
      setAmount('');
      setDescription('');
      setInstallments(1);
      setStatus('Transação registrada.');
    }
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

  return (
      <form aria-busy={submitting} className="flex flex-1 flex-col gap-3" noValidate onSubmit={handleSubmit}>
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
        {onManageCategories && (
          <button
            className="-mt-2 self-start text-xs text-finno-muted underline-offset-2 hover:text-finno-ink hover:underline"
            onClick={onManageCategories}
            type="button"
          >
            Não achou a categoria? Crie uma nova
          </button>
        )}

        <label className="block text-xs text-finno-muted">
          Conta
          <select className="field mt-1" name="account" onChange={event => setAccountId(event.target.value)} value={accountId}>
            {!accountId && <option disabled value="">Escolha uma conta</option>}
            {accounts.map(account => (
              <option key={account.id} value={account.id}>{account.label}</option>
            ))}
          </select>
          {accounts.some(account => account.id === accountId && isOutsideNetWorth(account)) && (
            <span className="mt-1 block text-[11px]">Só muda o saldo desta conta: a recarga já contou como despesa.</span>
          )}
          {refusedAccount && (
            <span className="mt-1 block text-[11px]">Em {refusedAccount.label}, o dinheiro só entra por transferência.</span>
          )}
        </label>

        {canSplit && (
          <label className="block text-xs text-finno-muted">
            Parcelas
            <select
              className="field num mt-1"
              name="installments"
              onChange={event => setInstallments(Number(event.target.value))}
              value={installments}
            >
              {installmentOptions.map(count => (
                <option key={count} value={count}>{count === 1 ? 'À vista' : `${count}x`}</option>
              ))}
            </select>
            {installments > 1 && (() => {
              const cents = parseAmountToCents(amount);
              if (cents === null || cents < installments) {
                return null;
              }
              const { first, others } = splitInstallments(cents, installments);
              return (
                <span className="mt-1 block text-[11px]">
                  <span className="num text-finno-ink">
                    {first === others
                      ? `${installments}x de ${formatBRL(others)}`
                      : `1x de ${formatBRL(first)} + ${installments - 1}x de ${formatBRL(others)}`}
                  </span>
                  {' '}· uma parcela por mês, a partir da data da compra
                </span>
              );
            })()}
          </label>
        )}

        <label className="block text-xs text-finno-muted">
          {canSplit && installments > 1 ? 'Data e hora da compra' : 'Data e hora'}
          <input
            aria-describedby={errors.paidAt ? 'paidAt-error' : undefined}
            aria-invalid={Boolean(errors.paidAt)}
            className="field num mt-1"
            max={now}
            name="paidAt"
            onChange={event => setPaidAt(event.target.value)}
            type="datetime-local"
            value={paidAt}
          />
        </label>
        {errorText('paidAt')}

        {submitError ? (
          <p className="min-h-4 text-xs text-finno-red" role="alert">{submitError}</p>
        ) : (
          <p aria-live="polite" className="min-h-4 text-xs text-finno-green">{status}</p>
        )}
        <div className="mt-auto flex gap-2 pt-2">
          <button className="h-11 flex-1 rounded-lg border border-finno-line text-finno-ink hover:bg-finno-raised" onClick={onCancel} type="button">
            {editing ? 'Cancelar' : 'Fechar'}
          </button>
          <button
            className="h-11 flex-[2] rounded-lg bg-finno-green font-bold text-finno-green-ink hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={submitting}
            type="submit"
          >
            {submitting ? 'Salvando...' : editing ? 'Salvar alterações' : submitLabel}
          </button>
        </div>
      </form>
  );
}
