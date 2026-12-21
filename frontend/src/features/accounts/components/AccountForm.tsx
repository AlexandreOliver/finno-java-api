import { useEffect, useRef, useState, type FormEvent } from 'react';
import { parseAmountToCents, todayISO } from '../../../shared/lib/format';
import { accountTypeLabel, type Account, type AccountType, type CreateAccountInput, type UpdateAccountInput } from '../../finance/model';

type AccountFormProps = {
  /** Conta em edição; sem ela, o formulário cria uma nova. */
  editing?: Account | null;
  /** Grava na API. Resolve com uma mensagem de erro, ou vazio quando deu certo. */
  onCreate: (input: CreateAccountInput) => Promise<string>;
  onUpdate: (id: string, input: UpdateAccountInput) => Promise<string>;
  onCancelEdit?: () => void;
  /** Data local de hoje (YYYY-MM-DD); injetável para testes. */
  today?: string;
};

type Errors = Partial<Record<'label' | 'openingBalance' | 'openedOn', string>>;

const types: AccountType[] = ['BANK', 'CASH'];
/** Limites da API: saldos são inteiros de 32 bits, em centavos. */
const MAX_CENTS = 2_147_483_647;

/** Aceita valores negativos ("-150,00"): o saldo de uma conta pode ser negativo. */
function parseSignedAmount(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) {
    return 0;
  }
  const negative = trimmed.startsWith('-') || trimmed.startsWith('−');
  const cents = parseAmountToCents(negative ? trimmed.slice(1) : trimmed);
  if (cents === null || cents > MAX_CENTS) {
    return null;
  }
  return negative ? -cents : cents;
}

function centsToInput(cents: number): string {
  const text = (Math.abs(cents) / 100).toFixed(2).replace('.', ',');
  return cents < 0 ? `-${text}` : text;
}

/**
 * Cria ou edita uma conta (ADRs 0014 e 0015). Na edição o tipo não muda, e o saldo atual
 * acompanha a diferença do saldo inicial.
 */
export default function AccountForm({ editing, onCreate, onUpdate, onCancelEdit, today = todayISO() }: AccountFormProps) {
  const [label, setLabel] = useState(editing?.label ?? '');
  const [type, setType] = useState<AccountType>(editing?.type ?? 'BANK');
  const [institutionName, setInstitutionName] = useState(editing?.institutionName ?? '');
  const [openingBalance, setOpeningBalance] = useState(editing ? centsToInput(editing.openingBalanceCents) : '');
  const [openedOn, setOpenedOn] = useState(editing?.openedOn ?? today);
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const labelRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      sectionRef.current?.scrollIntoView?.({ block: 'start' });
      labelRef.current?.focus({ preventScroll: true });
    }
  }, [editing]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const openingBalanceCents = parseSignedAmount(openingBalance);
    const nextErrors: Errors = {};
    if (!label.trim()) {
      nextErrors.label = 'Dê um nome para a conta.';
    }
    if (openingBalanceCents === null) {
      nextErrors.openingBalance = 'Informe um valor válido, como 1.250,00 ou -80,00.';
    }
    if (!openedOn) {
      nextErrors.openedOn = 'Informe a data de abertura.';
    } else if (openedOn > today) {
      nextErrors.openedOn = 'A data de abertura não pode estar no futuro.';
    } else if (openedOn < '1970-01-01') {
      nextErrors.openedOn = 'A data de abertura deve ser a partir de 1970.';
    }
    setErrors(nextErrors);
    setSubmitError('');
    if (Object.keys(nextErrors).length > 0 || openingBalanceCents === null) {
      setStatus('');
      return;
    }

    const fields = {
      label: label.trim(),
      institutionName: type === 'CASH' ? null : institutionName.trim() || null,
      openingBalanceCents,
      openedOn,
    };
    setSubmitting(true);
    setStatus('');
    const error = editing ? await onUpdate(editing.id, fields) : await onCreate({ ...fields, type });
    setSubmitting(false);
    if (error) {
      setSubmitError(error);
      return;
    }
    if (!editing) {
      setLabel('');
      setInstitutionName('');
      setOpeningBalance('');
      setOpenedOn(today);
      setStatus('Conta criada.');
    }
  }

  const errorText = (field: keyof Errors) =>
    errors[field] && <span className="-mt-2 text-xs text-finno-red" id={`${field}-error`}>{errors[field]}</span>;

  return (
    <section aria-labelledby="account-form-title" className="panel flex-[1_1_300px] scroll-mt-4 self-start" ref={sectionRef}>
      <h2 className="text-sm font-semibold" id="account-form-title">{editing ? 'Editar conta' : 'Nova conta'}</h2>
      <form aria-busy={submitting} className="mt-3 flex flex-col gap-3" noValidate onSubmit={handleSubmit}>
        <label className="block text-xs text-finno-muted">
          Nome
          <input
            aria-describedby={errors.label ? 'label-error' : undefined}
            aria-invalid={Boolean(errors.label)}
            className="field mt-1"
            maxLength={100}
            name="label"
            onChange={event => setLabel(event.target.value)}
            placeholder="Ex.: Conta salário"
            ref={labelRef}
            value={label}
          />
        </label>
        {errorText('label')}

        {editing ? (
          <p className="text-xs text-finno-muted">
            Tipo: <span className="text-finno-ink">{accountTypeLabel[type]}</span> (não muda depois do cadastro)
          </p>
        ) : (
          <div aria-label="Tipo da conta" className="grid grid-cols-2 gap-1 rounded-lg border border-finno-line bg-finno-field p-1" role="group">
            {types.map(option => (
              <button
                aria-pressed={type === option}
                className={`h-10 rounded-md text-[13px] ${type === option ? 'bg-finno-raised font-semibold text-finno-ink' : 'text-finno-muted hover:text-finno-ink'}`}
                key={option}
                onClick={() => setType(option)}
                type="button"
              >
                {accountTypeLabel[option]}
              </button>
            ))}
          </div>
        )}

        {type === 'BANK' && (
          <label className="block text-xs text-finno-muted">
            Instituição (opcional)
            <input
              className="field mt-1"
              maxLength={120}
              name="institution"
              onChange={event => setInstitutionName(event.target.value)}
              placeholder="Ex.: Banco Exemplo"
              value={institutionName}
            />
          </label>
        )}

        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
          <label className="block text-xs text-finno-muted">
            Saldo inicial
            <input
              aria-describedby={errors.openingBalance ? 'openingBalance-error' : undefined}
              aria-invalid={Boolean(errors.openingBalance)}
              className="field num mt-1"
              inputMode="decimal"
              name="openingBalance"
              onChange={event => setOpeningBalance(event.target.value)}
              placeholder="0,00"
              value={openingBalance}
            />
          </label>
          <label className="block text-xs text-finno-muted">
            Data de abertura
            <input
              aria-describedby={errors.openedOn ? 'openedOn-error' : undefined}
              aria-invalid={Boolean(errors.openedOn)}
              className="field num mt-1"
              max={today}
              min="1970-01-01"
              name="openedOn"
              onChange={event => setOpenedOn(event.target.value)}
              type="date"
              value={openedOn}
            />
          </label>
        </div>
        {errorText('openingBalance')}
        {errorText('openedOn')}
        <p className="-mt-1 text-[11px] text-finno-muted">
          O saldo inicial é quanto havia na conta na data de abertura. Ele só entra no histórico a partir dessa data.
        </p>

        <div className="mt-1 flex gap-2">
          <button
            className="h-11 flex-1 rounded-lg bg-finno-green font-bold text-finno-green-ink hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={submitting}
            type="submit"
          >
            {submitting ? 'Salvando...' : editing ? 'Salvar alterações' : 'Criar conta'}
          </button>
          {editing && (
            <button className="h-11 rounded-lg border border-finno-line px-4 text-finno-muted hover:text-finno-ink" onClick={onCancelEdit} type="button">
              Cancelar
            </button>
          )}
        </div>
        {submitError ? (
          <p className="min-h-4 text-xs text-finno-red" role="alert">{submitError}</p>
        ) : (
          <p aria-live="polite" className="min-h-4 text-xs text-finno-green">{status}</p>
        )}
      </form>
    </section>
  );
}
