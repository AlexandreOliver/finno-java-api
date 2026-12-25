import { useState, type FormEvent } from 'react';
import { parseAmountToCents } from '../../../shared/lib/format';
import type { Category, TransactionType } from '../../finance/model';
import type { Goal, GoalPeriod, SaveGoalInput } from '../model/goal';

type GoalFormProps = {
  categories: Category[];
  editing?: Goal | null;
  /** Grava na API. Resolve com uma mensagem de erro, ou vazio quando deu certo. */
  onSubmit: (input: SaveGoalInput) => Promise<string>;
  onCancel: () => void;
};

const MAX_AMOUNT_CENTS = 2_147_483_647;
const TOTAL = '';
const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

/**
 * Cria ou edita uma meta (ADR 0027): gasto (um teto) ou receita (um mínimo), de uma categoria ou
 * do total, por mês ou por ano.
 */
export default function GoalForm({ categories, editing, onSubmit, onCancel }: GoalFormProps) {
  const [type, setType] = useState<TransactionType>(editing?.type ?? 'SAIDA');
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? TOTAL);
  const [period, setPeriod] = useState<GoalPeriod>(editing?.period ?? 'MONTHLY');
  const [amount, setAmount] = useState(editing ? centsToInput(editing.amountCents) : '');
  const [amountError, setAmountError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const visibleCategories = categories.filter(category => category.appliesTo === type);

  function changeType(next: TransactionType) {
    setType(next);
    if (categories.find(category => category.id === categoryId)?.appliesTo !== next) {
      setCategoryId(TOTAL);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountCents = parseAmountToCents(amount);
    setSubmitError('');
    if (amountCents === null || amountCents <= 0 || amountCents > MAX_AMOUNT_CENTS) {
      setAmountError('Informe um valor maior que zero, como 800,00.');
      return;
    }
    setAmountError('');
    setSubmitting(true);
    const error = await onSubmit({ type, categoryId: categoryId || null, period, amountCents });
    setSubmitting(false);
    if (error) {
      setSubmitError(error);
    }
  }

  const toggle = 'grid gap-1 rounded-lg border border-finno-line bg-finno-field p-1';
  const option = (active: boolean, activeClass = 'bg-finno-raised font-semibold text-finno-ink') =>
    `h-10 rounded-md text-[13px] ${active ? activeClass : 'text-finno-muted hover:text-finno-ink'}`;

  return (
    <form aria-busy={submitting} className="flex flex-1 flex-col gap-3" noValidate onSubmit={handleSubmit}>
      <div aria-label="Tipo da meta" className={`${toggle} grid-cols-2`} role="group">
        <button aria-pressed={type === 'SAIDA'} className={option(type === 'SAIDA', 'bg-[#3a1f1c] font-semibold text-finno-red')} onClick={() => changeType('SAIDA')} type="button">
          Gasto
        </button>
        <button aria-pressed={type === 'ENTRADA'} className={option(type === 'ENTRADA', 'bg-[#16362a] font-semibold text-finno-green')} onClick={() => changeType('ENTRADA')} type="button">
          Receita
        </button>
      </div>
      <p className="-mt-1 text-[11px] text-finno-muted">
        {type === 'SAIDA' ? 'Um teto: gastar no máximo este valor.' : 'Um mínimo: receber pelo menos este valor.'}
      </p>

      <label className="block text-xs text-finno-muted">
        Categoria
        <select className="field mt-1" name="category" onChange={event => setCategoryId(event.target.value)} value={categoryId}>
          <option value={TOTAL}>{type === 'SAIDA' ? 'Todas as despesas' : 'Todas as receitas'}</option>
          {visibleCategories.map(category => (
            <option key={category.id} value={category.id}>{category.label}</option>
          ))}
        </select>
      </label>

      <div aria-label="Período" className={`${toggle} grid-cols-2`} role="group">
        <button aria-pressed={period === 'MONTHLY'} className={option(period === 'MONTHLY')} onClick={() => setPeriod('MONTHLY')} type="button">
          Por mês
        </button>
        <button aria-pressed={period === 'YEARLY'} className={option(period === 'YEARLY')} onClick={() => setPeriod('YEARLY')} type="button">
          Por ano
        </button>
      </div>

      <label className="block text-xs text-finno-muted">
        {type === 'SAIDA' ? 'Gastar no máximo' : 'Receber pelo menos'}
        <input
          aria-describedby={amountError ? 'goal-amount-error' : undefined}
          aria-invalid={Boolean(amountError)}
          className="field num mt-1 h-12 text-lg font-semibold"
          inputMode="decimal"
          name="amount"
          onChange={event => setAmount(event.target.value)}
          placeholder="0,00"
          value={amount}
        />
      </label>
      {amountError && <span className="-mt-2 block text-xs text-finno-red" id="goal-amount-error">{amountError}</span>}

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
          {submitting ? 'Salvando...' : editing ? 'Salvar alterações' : 'Criar meta'}
        </button>
      </div>
    </form>
  );
}
