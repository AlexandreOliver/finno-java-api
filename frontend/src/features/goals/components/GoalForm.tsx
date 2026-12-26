import { useState, type FormEvent } from 'react';
import { parseAmountToCents } from '../../../shared/lib/format';
import type { Category } from '../../finance/model';
import {
  describeGoal,
  describeTarget,
  describeValidity,
  formatGoalUnit,
  type Goal,
  type GoalKind,
  type GoalPeriod,
  type SaveGoalInput,
  type UpdateGoalInput,
} from '../model/goal';

type GoalFormProps = {
  categories: Category[];
  /** Mês escolhido, como "2026-12": a meta nova começa nele; a mudança vale nele ou dele em diante. */
  month: string;
  editing?: Goal | null;
  /** Grava na API. Resolve com uma mensagem de erro, ou vazio quando deu certo. */
  onSubmit: (input: SaveGoalInput | UpdateGoalInput) => Promise<string>;
  onCancel: () => void;
};

/** Na poupança, percentual ou valor; na reserva, meses do gasto médio ou valor. */
type Mode = 'AMOUNT' | 'RELATIVE';

const MAX_AMOUNT_CENTS = 2_147_483_647;
const TOTAL = '';
const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

const kindOptions: { kind: GoalKind; label: string; active: string; hint: string }[] = [
  { kind: 'SAIDA', label: 'Gasto', active: 'bg-[#3a1f1c] font-semibold text-finno-red', hint: 'Um teto: gastar no máximo este valor.' },
  { kind: 'ENTRADA', label: 'Receita', active: 'bg-[#16362a] font-semibold text-finno-green', hint: 'Um mínimo: receber pelo menos este valor.' },
  {
    kind: 'SAVINGS',
    label: 'Poupança',
    active: 'bg-[#16362a] font-semibold text-finno-green',
    hint: 'Guardar por mês: conta o que você transfere para as contas de reserva de emergência e, com a reserva completa, também para investimentos fora do disponível.',
  },
  {
    kind: 'EMERGENCY_RESERVE',
    label: 'Reserva',
    active: 'bg-[#16362a] font-semibold text-finno-green',
    hint: 'Quanto ter guardado: o saldo das contas de reserva, comparado com meses do seu gasto médio.',
  },
];

function initialMode(goal?: Goal | null): Mode {
  if (!goal) {
    return 'RELATIVE';
  }
  return goal.percent !== null || goal.months !== null ? 'RELATIVE' : 'AMOUNT';
}

/**
 * Cria uma meta (ADR 0027 e 0030) a partir do mês escolhido, ou só nele, ou muda o alvo de uma meta
 * só no mês ou dele em diante. Tipo, categoria e período não mudam numa meta existente.
 */
export default function GoalForm({ categories, month, editing, onSubmit, onCancel }: GoalFormProps) {
  const [type, setType] = useState<GoalKind>(editing?.type ?? 'SAIDA');
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? TOTAL);
  const [period, setPeriod] = useState<GoalPeriod>(editing?.period ?? 'MONTHLY');
  const [mode, setMode] = useState<Mode>(initialMode(editing));
  const [amount, setAmount] = useState(editing?.amountCents ? centsToInput(editing.amountCents) : '');
  const [percent, setPercent] = useState(editing?.percent ? String(editing.percent) : '30');
  const [months, setMonths] = useState(editing?.months ? String(editing.months) : '6');
  const [onlyThis, setOnlyThis] = useState(false);
  const [fieldError, setFieldError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const goalType = editing?.type ?? type;
  const flexible = goalType === 'SAVINGS' || goalType === 'EMERGENCY_RESERVE';
  const monthlyOnly = flexible;
  const effectivePeriod: GoalPeriod = monthlyOnly ? 'MONTHLY' : period;
  // A poupança é um percentual de uma receita; as outras, da categoria do próprio tipo.
  const categoryType = goalType === 'SAIDA' ? 'SAIDA' : 'ENTRADA';
  const visibleCategories = categories.filter(category => category.appliesTo === categoryType);
  const unit = formatGoalUnit(effectivePeriod, month);
  const relative = flexible && mode === 'RELATIVE';

  function changeType(next: GoalKind) {
    setType(next);
    const nextCategoryType = next === 'SAIDA' ? 'SAIDA' : 'ENTRADA';
    if (next === 'EMERGENCY_RESERVE' || categories.find(category => category.id === categoryId)?.appliesTo !== nextCategoryType) {
      setCategoryId(TOTAL);
    }
    setFieldError('');
  }

  /** O alvo digitado, ou uma mensagem de erro. */
  function readTarget(): Pick<SaveGoalInput, 'amountCents' | 'percent' | 'months'> | string {
    if (relative && goalType === 'SAVINGS') {
      const value = Number(percent);
      return Number.isInteger(value) && value >= 1 && value <= 100
        ? { amountCents: null, percent: value, months: null }
        : 'Informe um percentual inteiro de 1 a 100.';
    }
    if (relative && goalType === 'EMERGENCY_RESERVE') {
      const value = Number(months);
      return Number.isInteger(value) && value >= 1 && value <= 24
        ? { amountCents: null, percent: null, months: value }
        : 'Informe de 1 a 24 meses.';
    }
    const cents = parseAmountToCents(amount);
    return cents === null || cents <= 0 || cents > MAX_AMOUNT_CENTS
      ? 'Informe um valor maior que zero, como 800,00.'
      : { amountCents: cents, percent: null, months: null };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError('');
    const target = readTarget();
    if (typeof target === 'string') {
      setFieldError(target);
      return;
    }
    setFieldError('');
    setSubmitting(true);
    const error = await onSubmit(
      editing
        ? { ...target, month, scope: onlyThis ? 'ONLY_THIS' : 'FROM_THIS' }
        : {
            type,
            categoryId: type === 'EMERGENCY_RESERVE' ? null : categoryId || null,
            period: effectivePeriod,
            ...target,
            month,
            onlyThisPeriod: onlyThis,
          },
    );
    setSubmitting(false);
    if (error) {
      setSubmitError(error);
    }
  }

  const toggle = 'grid gap-1 rounded-lg border border-finno-line bg-finno-field p-1';
  const option = (active: boolean, activeClass = 'bg-finno-raised font-semibold text-finno-ink') =>
    `h-10 min-w-0 truncate rounded-md px-1 text-[12px] min-[400px]:text-[13px] ${active ? activeClass : 'text-finno-muted hover:text-finno-ink'}`;
  const amountLabel = goalType === 'SAIDA' ? 'Gastar no máximo'
    : goalType === 'ENTRADA' ? 'Receber pelo menos'
      : goalType === 'SAVINGS' ? 'Guardar por mês' : 'Ter guardado pelo menos';

  return (
    <form aria-busy={submitting} className="flex flex-1 flex-col gap-3" noValidate onSubmit={handleSubmit}>
      {editing ? (
        <div className="rounded-lg border border-finno-line bg-finno-field px-3 py-2.5">
          <span className="block font-medium">{describeGoal(editing)}</span>
          <span className="block text-xs text-finno-muted">{describeTarget(editing)}, {describeValidity(editing)}</span>
        </div>
      ) : (
        <>
          <div aria-label="Tipo da meta" className={`${toggle} grid-cols-4`} role="group">
            {kindOptions.map(item => (
              <button
                aria-pressed={type === item.kind}
                className={option(type === item.kind, item.active)}
                key={item.kind}
                onClick={() => changeType(item.kind)}
                type="button"
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="-mt-1 text-[11px] text-finno-muted">{kindOptions.find(item => item.kind === type)?.hint}</p>

          {type !== 'EMERGENCY_RESERVE' && (
            <label className="block text-xs text-finno-muted">
              {type === 'SAVINGS' ? 'Sobre as receitas de' : 'Categoria'}
              <select className="field mt-1" name="category" onChange={event => setCategoryId(event.target.value)} value={categoryId}>
                <option value={TOTAL}>{type === 'SAIDA' ? 'Todas as despesas' : 'Todas as receitas'}</option>
                {visibleCategories.map(category => (
                  <option key={category.id} value={category.id}>{category.label}</option>
                ))}
              </select>
            </label>
          )}

          {!monthlyOnly && (
            <div aria-label="Período" className={`${toggle} grid-cols-2`} role="group">
              <button aria-pressed={period === 'MONTHLY'} className={option(period === 'MONTHLY')} onClick={() => setPeriod('MONTHLY')} type="button">
                Por mês
              </button>
              <button aria-pressed={period === 'YEARLY'} className={option(period === 'YEARLY')} onClick={() => setPeriod('YEARLY')} type="button">
                Por ano
              </button>
            </div>
          )}
        </>
      )}

      {flexible && (
        <div aria-label="Como medir" className={`${toggle} grid-cols-2`} role="group">
          <button aria-pressed={mode === 'RELATIVE'} className={option(mode === 'RELATIVE')} onClick={() => setMode('RELATIVE')} type="button">
            {goalType === 'SAVINGS' ? 'Percentual' : 'Meses de gasto'}
          </button>
          <button aria-pressed={mode === 'AMOUNT'} className={option(mode === 'AMOUNT')} onClick={() => setMode('AMOUNT')} type="button">
            Valor
          </button>
        </div>
      )}

      {relative ? (
        <label className="block text-xs text-finno-muted">
          {goalType === 'SAVINGS' ? 'Guardar quantos % das receitas' : 'Quantos meses do gasto médio'}
          <input
            aria-describedby={fieldError ? 'goal-amount-error' : undefined}
            aria-invalid={Boolean(fieldError)}
            className="field num mt-1 h-12 text-lg font-semibold"
            inputMode="numeric"
            max={goalType === 'SAVINGS' ? 100 : 24}
            min={1}
            name={goalType === 'SAVINGS' ? 'percent' : 'months'}
            onChange={event => (goalType === 'SAVINGS' ? setPercent : setMonths)(event.target.value)}
            type="number"
            value={goalType === 'SAVINGS' ? percent : months}
          />
        </label>
      ) : (
        <label className="block text-xs text-finno-muted">
          {amountLabel}
          <input
            aria-describedby={fieldError ? 'goal-amount-error' : undefined}
            aria-invalid={Boolean(fieldError)}
            className="field num mt-1 h-12 text-lg font-semibold"
            inputMode="decimal"
            name="amount"
            onChange={event => setAmount(event.target.value)}
            placeholder="0,00"
            value={amount}
          />
        </label>
      )}
      {fieldError && <span className="-mt-2 block text-xs text-finno-red" id="goal-amount-error">{fieldError}</span>}
      {relative && goalType === 'EMERGENCY_RESERVE' && (
        <p className="-mt-1 text-[11px] text-finno-muted">
          O gasto médio é o dos 6 meses anteriores; o alvo acompanha quando ele muda. O comum é ter de 6 a 12 meses.
        </p>
      )}

      <div>
        <span className="block text-xs text-finno-muted" id="goal-scope-label">{editing ? 'Mudar o valor' : 'Vale'}</span>
        <div aria-labelledby="goal-scope-label" className={`${toggle} mt-1 grid-cols-2`} role="group">
          <button aria-pressed={!onlyThis} className={option(!onlyThis)} onClick={() => setOnlyThis(false)} type="button">
            A partir de {unit}
          </button>
          <button aria-pressed={onlyThis} className={option(onlyThis)} onClick={() => setOnlyThis(true)} type="button">
            Só em {unit}
          </button>
        </div>
        <p className="mt-1 text-[11px] text-finno-muted">
          {onlyThis
            ? editing
              ? 'Os outros períodos continuam com o valor de antes.'
              : 'A meta não continua nos períodos seguintes.'
            : editing
              ? 'Os períodos anteriores continuam com o valor de antes.'
              : 'A meta continua valendo nos períodos seguintes, até você mudar ou encerrar.'}
        </p>
      </div>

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
