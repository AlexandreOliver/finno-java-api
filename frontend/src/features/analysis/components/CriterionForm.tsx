import { useState, type FormEvent } from 'react';
import { formatBRL, parseAmountToCents } from '../../../shared/lib/format';
import type { Account } from '../../finance/model';
import {
  CRITERION_KINDS,
  criterionHint,
  criterionTitle,
  type Criterion,
  type CriterionKind,
  type SaveCriterionInput,
} from '../model/analysis';

const MAX_AMOUNT_CENTS = 99_999_999_999;

type CriterionFormProps = {
  /** Critérios que já existem: um de cada tipo e, no teto da fatura, um por cartão. */
  criteria: Criterion[];
  cards: Account[];
  editing?: Criterion;
  onSubmit: (input: SaveCriterionInput) => Promise<string | null>;
  onCancel: () => void;
};

/** Valor em centavos como o usuário digita: "1.500,00". */
function centsToInput(cents: number | null): string {
  return cents === null ? '' : formatBRL(cents).replace(/^R\$\s?/, '');
}

/**
 * Cria ou edita um critério (ADR 0028). Ao criar, escolhe o tipo entre os que ainda não existem;
 * os parâmetros mudam com o tipo. Ao editar, o tipo e o cartão ficam fixos.
 */
export default function CriterionForm({ criteria, cards, editing, onSubmit, onCancel }: CriterionFormProps) {
  const freeCards = cards.filter(card => !criteria.some(criterion => criterion.kind === 'CARD_INVOICE_CEILING' && criterion.accountId === card.id));
  const available = CRITERION_KINDS.filter(kind => kind === 'CARD_INVOICE_CEILING'
    ? freeCards.length > 0
    : !criteria.some(criterion => criterion.kind === kind));
  const [kind, setKind] = useState<CriterionKind | ''>(editing?.kind ?? available[0] ?? '');
  const [required, setRequired] = useState(editing?.required ?? true);
  const [amount, setAmount] = useState(centsToInput(editing?.amountCents ?? null));
  const [percent, setPercent] = useState(editing?.percent !== null && editing?.percent !== undefined ? String(editing.percent) : '');
  const [months, setMonths] = useState(editing?.months !== null && editing?.months !== undefined ? String(editing.months) : '3');
  const [reserveInMonths, setReserveInMonths] = useState(editing ? editing.months !== null : true);
  const [accountId, setAccountId] = useState(editing?.accountId ?? freeCards[0]?.id ?? '');
  const [fieldError, setFieldError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!kind) {
    return (
      <div className="flex flex-1 flex-col gap-3">
        <p className="text-sm text-finno-muted">Você já tem todos os tipos de critério. Edite um dos que existem.</p>
        <button className="h-11 rounded-lg border border-finno-line text-finno-ink hover:bg-finno-raised" onClick={onCancel} type="button">
          Fechar
        </button>
      </div>
    );
  }

  const usesAmount = kind === 'MIN_SURPLUS' || kind === 'CARD_INVOICE_CEILING' || (kind === 'MIN_RESERVE' && !reserveInMonths);
  const usesPercent = kind === 'MIN_SAVINGS_RATE' || kind === 'MAX_INSTALLMENT_LOAD';
  const usesMonths = kind === 'MIN_RESERVE' && reserveInMonths;
  const usesGoals = kind === 'CATEGORY_GOALS' || kind === 'TOTAL_SPENDING_GOALS' || kind === 'REVENUE_GOALS';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!kind) {
      return;
    }
    setSubmitError('');
    let amountCents: number | null = null;
    let percentValue: number | null = null;
    let monthsValue: number | null = null;
    if (usesAmount) {
      amountCents = parseAmountToCents(amount);
      const zeroAllowed = kind !== 'CARD_INVOICE_CEILING';
      if (amountCents === null || amountCents > MAX_AMOUNT_CENTS || (!zeroAllowed && amountCents === 0)) {
        setFieldError(zeroAllowed ? 'Informe um valor, como 500,00 ou 0.' : 'Informe um valor maior que zero, como 1.500,00.');
        return;
      }
    }
    if (usesPercent) {
      percentValue = Number(percent);
      if (!Number.isInteger(percentValue) || percentValue < 1 || percentValue > 100) {
        setFieldError('Informe uma porcentagem inteira, de 1 a 100.');
        return;
      }
    }
    if (usesMonths) {
      monthsValue = Number(months);
      if (!Number.isInteger(monthsValue) || monthsValue < 1 || monthsValue > 60) {
        setFieldError('Informe de 1 a 60 meses.');
        return;
      }
    }
    if (kind === 'CARD_INVOICE_CEILING' && !accountId) {
      setFieldError('Escolha o cartão.');
      return;
    }
    setFieldError('');
    setSubmitting(true);
    const error = await onSubmit({
      kind,
      required,
      amountCents,
      percent: percentValue,
      months: monthsValue,
      accountId: kind === 'CARD_INVOICE_CEILING' ? accountId : null,
    });
    setSubmitting(false);
    if (error) {
      setSubmitError(error);
    }
  }

  const toggle = 'grid grid-cols-2 gap-1 rounded-lg border border-finno-line bg-finno-field p-1';
  const option = (active: boolean) =>
    `h-10 rounded-md text-[13px] ${active ? 'bg-finno-raised font-semibold text-finno-ink' : 'text-finno-muted hover:text-finno-ink'}`;

  return (
    <form aria-busy={submitting} className="flex flex-1 flex-col gap-3" noValidate onSubmit={handleSubmit}>
      {editing ? (
        <div className="rounded-lg border border-finno-line bg-finno-field px-3 py-2.5">
          <span className="block font-medium">{criterionTitle[editing.kind]}</span>
          {editing.accountLabel && <span className="block text-xs text-finno-muted">{editing.accountLabel}</span>}
        </div>
      ) : (
        <label className="block text-xs text-finno-muted">
          Tipo
          <select
            className="field mt-1"
            name="kind"
            onChange={event => {
              setKind(event.target.value as CriterionKind);
              setFieldError('');
            }}
            value={kind}
          >
            {available.map(item => (
              <option key={item} value={item}>{criterionTitle[item]}</option>
            ))}
          </select>
        </label>
      )}
      <p className="-mt-1 text-[11px] text-finno-muted">{criterionHint[kind]}</p>

      {kind === 'CARD_INVOICE_CEILING' && !editing && (
        <label className="block text-xs text-finno-muted">
          Cartão
          <select className="field mt-1" name="card" onChange={event => setAccountId(event.target.value)} value={accountId}>
            {freeCards.map(card => (
              <option key={card.id} value={card.id}>{card.label}</option>
            ))}
          </select>
        </label>
      )}

      {kind === 'MIN_RESERVE' && (
        <div aria-label="Reserva em" className={toggle} role="group">
          <button aria-pressed={reserveInMonths} className={option(reserveInMonths)} onClick={() => setReserveInMonths(true)} type="button">
            Meses do gasto médio
          </button>
          <button aria-pressed={!reserveInMonths} className={option(!reserveInMonths)} onClick={() => setReserveInMonths(false)} type="button">
            Valor em reais
          </button>
        </div>
      )}

      {usesAmount && (
        <label className="block text-xs text-finno-muted">
          {kind === 'MIN_SURPLUS' ? 'Sobra de pelo menos' : kind === 'MIN_RESERVE' ? 'Reserva de pelo menos' : 'Fatura de no máximo'}
          <input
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
      {usesPercent && (
        <label className="block text-xs text-finno-muted">
          {kind === 'MIN_SAVINGS_RATE' ? 'Guardar pelo menos (% da receita)' : 'Parcelas de no máximo (% da receita)'}
          <input
            aria-invalid={Boolean(fieldError)}
            className="field num mt-1 h-12 text-lg font-semibold"
            inputMode="numeric"
            name="percent"
            onChange={event => setPercent(event.target.value)}
            placeholder={kind === 'MIN_SAVINGS_RATE' ? '10' : '30'}
            value={percent}
          />
        </label>
      )}
      {usesMonths && (
        <label className="block text-xs text-finno-muted">
          Quantos meses de despesa média
          <input
            aria-invalid={Boolean(fieldError)}
            className="field num mt-1 h-12 text-lg font-semibold"
            inputMode="numeric"
            name="months"
            onChange={event => setMonths(event.target.value)}
            value={months}
          />
        </label>
      )}
      {usesGoals && (
        <p className="rounded-lg border border-finno-line-soft bg-finno-field px-3 py-2 text-xs text-finno-muted">
          Usa as metas que você define no Planejamento. Sem metas, o critério não tem o que avaliar e passa.
        </p>
      )}
      {fieldError && <span className="-mt-1 block text-xs text-finno-red" role="alert">{fieldError}</span>}

      <div>
        <span className="block text-xs text-finno-muted" id="criterion-weight-label">Peso</span>
        <div aria-labelledby="criterion-weight-label" className={`${toggle} mt-1`} role="group">
          <button aria-pressed={required} className={option(required)} onClick={() => setRequired(true)} type="button">
            Obrigatório
          </button>
          <button aria-pressed={!required} className={option(!required)} onClick={() => setRequired(false)} type="button">
            Desejável
          </button>
        </div>
        <p className="mt-1 text-[11px] text-finno-muted">
          {required
            ? 'Na simulação, a opção que falhar neste critério é descartada.'
            : 'Na simulação, a opção que falhar neste critério perde pontos, mas continua valendo.'}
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
          {submitting ? 'Salvando...' : editing ? 'Salvar alterações' : 'Criar critério'}
        </button>
      </div>
    </form>
  );
}
