import { useState, type FormEvent } from 'react';
import { parseAmountToCents, todayISO } from '../../../shared/lib/format';
import { accountTypeLabel, type Account, type AccountType, type CreateAccountInput, type UpdateAccountInput } from '../../finance/model';
import AccountTypeIcon from './AccountTypeIcon';
import { treatmentOf, type WealthTreatment } from '../model/account';

type AccountFormProps = {
  /** Conta em edição; sem ela, o formulário cria uma nova. */
  editing?: Account | null;
  /** Grava na API. Resolve com uma mensagem de erro, ou vazio quando deu certo. */
  onCreate: (input: CreateAccountInput) => Promise<string>;
  onUpdate: (id: string, input: UpdateAccountInput) => Promise<string>;
  /** Fecha o painel sem gravar. */
  onCancel: () => void;
  /** Data local de hoje (YYYY-MM-DD); injetável para testes. */
  today?: string;
};

type Errors = Partial<Record<'label' | 'openingBalance' | 'openedOn' | 'cardDays' | 'treatment', string>>;

const treatments: { value: WealthTreatment; label: string; hint: string }[] = [
  { value: 'AVAILABLE', label: 'Disponível', hint: 'Dinheiro que você pode gastar. Conta no saldo disponível e no patrimônio.' },
  { value: 'NET_WORTH_ONLY', label: 'Só patrimônio', hint: 'Continua sendo seu, mas não é para gastar no dia a dia, como uma reserva ou um investimento.' },
  {
    value: 'OUTSIDE',
    label: 'Fora do patrimônio',
    hint: 'Dinheiro que não volta, como o de um cartão de transporte. Transferir para cá conta como despesa, e o que você gastar aqui só baixa o saldo desta conta. Depois do primeiro lançamento, esta opção não muda mais.',
  },
];

const types: AccountType[] = ['BANK', 'CASH', 'POT', 'INVESTMENT', 'CREDIT_CARD'];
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

/** Dia do mês, de 1 a 31; vazio ou fora disso é inválido. */
function parseDay(input: string): number | null {
  const day = Number(input.trim());
  return Number.isInteger(day) && day >= 1 && day <= 31 ? day : null;
}

function centsToInput(cents: number): string {
  const text = (Math.abs(cents) / 100).toFixed(2).replace('.', ',');
  return cents < 0 ? `-${text}` : text;
}

/**
 * Cria ou edita uma conta (ADRs 0014 e 0015), dentro do painel lateral (ADR 0022). Na edição o
 * tipo só muda de banco ou espécie para caixinha (ADR 0044), e o saldo atual acompanha a diferença do saldo inicial. Quem abre o painel
 * fecha-o quando a gravação dá certo. No cartão (ADR 0025), o saldo inicial é o valor devido na
 * abertura, digitado como positivo e gravado como negativo.
 */
export default function AccountForm({ editing, onCreate, onUpdate, onCancel, today = todayISO() }: AccountFormProps) {
  const [label, setLabel] = useState(editing?.label ?? '');
  const [type, setType] = useState<AccountType>(editing?.type ?? 'BANK');
  const [institutionName, setInstitutionName] = useState(editing?.institutionName ?? '');
  const isCard = type === 'CREDIT_CARD';
  const [openingBalance, setOpeningBalance] = useState(
    editing ? centsToInput(editing.type === 'CREDIT_CARD' ? -editing.openingBalanceCents : editing.openingBalanceCents) : '',
  );
  const [closingDay, setClosingDay] = useState(editing?.closingDay ? String(editing.closingDay) : '');
  const [dueDay, setDueDay] = useState(editing?.dueDay ? String(editing.dueDay) : '');
  const [openedOn, setOpenedOn] = useState(editing?.openedOn ?? today);
  const [emergencyReserve, setEmergencyReserve] = useState(editing?.emergencyReserve ?? false);
  /** Sem uma escolha, vale o comum do tipo: só o investimento fica fora do disponível (ADR 0043). */
  const [chosenTreatment, setChosenTreatment] = useState<WealthTreatment | null>(editing ? treatmentOf(editing) : null);
  /** A caixinha nunca é disponível, e a opção dela é sempre escolhida: fora do patrimônio não tem volta depois do uso (ADR 0044). */
  const isPot = type === 'POT';
  const treatment: WealthTreatment | null = isCard ? 'AVAILABLE'
    : isPot ? (chosenTreatment === 'AVAILABLE' ? null : chosenTreatment)
    : chosenTreatment ?? (type === 'INVESTMENT' ? 'NET_WORTH_ONLY' : 'AVAILABLE');
  const treatmentOptions = isPot ? treatments.filter(option => option.value !== 'AVAILABLE') : treatments;
  const typeOptions = !editing ? types : editing.type === 'BANK' || editing.type === 'CASH' ? [editing.type, 'POT' as const] : null;
  const isReserve = treatment === 'NET_WORTH_ONLY' && emergencyReserve;
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const typedBalance = parseSignedAmount(openingBalance);
    const openingBalanceCents = typedBalance === null ? null : isCard ? -typedBalance : typedBalance;
    const closing = parseDay(closingDay);
    const due = parseDay(dueDay);
    const nextErrors: Errors = {};
    if (isCard && (closing === null || due === null)) {
      nextErrors.cardDays = 'Informe os dias de fechamento e de vencimento, de 1 a 31.';
    }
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
    if (treatment === null) {
      nextErrors.treatment = 'Escolha como este dinheiro conta.';
    }
    setErrors(nextErrors);
    setSubmitError('');
    if (Object.keys(nextErrors).length > 0 || openingBalanceCents === null || treatment === null) {
      return;
    }

    const fields = {
      label: label.trim(),
      type,
      institutionName: type === 'CASH' ? null : institutionName.trim() || null,
      openingBalanceCents,
      openedOn,
      closingDay: isCard ? closing : null,
      dueDay: isCard ? due : null,
      emergencyReserve: isReserve,
      countsAsAvailable: type === 'INVESTMENT' && treatment === 'AVAILABLE',
      wealthTreatment: treatment,
    };
    setSubmitting(true);
    const error = editing ? await onUpdate(editing.id, fields) : await onCreate(fields);
    setSubmitting(false);
    if (error) {
      setSubmitError(error);
    }
  }

  const errorText = (field: keyof Errors) =>
    errors[field] && <span className="-mt-2 text-xs text-finno-red" id={`${field}-error`}>{errors[field]}</span>;

  return (
    <form aria-busy={submitting} className="flex flex-1 flex-col gap-3" noValidate onSubmit={handleSubmit}>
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
            value={label}
          />
        </label>
        {errorText('label')}

        {!typeOptions ? (
          <p className="text-xs text-finno-muted">
            Tipo: <span className="text-finno-ink">{accountTypeLabel[type]}</span> (não muda depois do cadastro)
          </p>
        ) : (
          <div aria-label="Tipo da conta" className={`grid gap-1 rounded-lg border border-finno-line bg-finno-field p-1 ${editing ? 'grid-cols-2' : 'grid-cols-3'}`} role="group">
            {typeOptions.map(option => (
              <button
                aria-pressed={type === option}
                className={`flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-md px-1 text-[12px] min-[400px]:text-[13px] ${type === option ? 'bg-finno-raised font-semibold text-finno-ink' : 'text-finno-muted hover:text-finno-ink'}`}
                key={option}
                onClick={() => setType(option)}
                type="button"
              >
                <AccountTypeIcon type={option} />
                {accountTypeLabel[option]}
              </button>
            ))}
          </div>
        )}
        {editing && isPot && editing.type !== 'POT' && (
          <p className="-mt-1 text-[11px] text-finno-muted">Os lançamentos continuam na conta. Depois de salvar, ela não volta a ser {accountTypeLabel[editing.type]}.</p>
        )}

        {type !== 'CASH' && (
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

        {isCard && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs text-finno-muted">
                Dia de fechamento
                <input
                  aria-describedby={errors.cardDays ? 'cardDays-error' : undefined}
                  aria-invalid={Boolean(errors.cardDays)}
                  className="field num mt-1"
                  inputMode="numeric"
                  max={31}
                  min={1}
                  name="closingDay"
                  onChange={event => setClosingDay(event.target.value)}
                  placeholder="Ex.: 6"
                  type="number"
                  value={closingDay}
                />
              </label>
              <label className="block text-xs text-finno-muted">
                Dia de vencimento
                <input
                  aria-describedby={errors.cardDays ? 'cardDays-error' : undefined}
                  aria-invalid={Boolean(errors.cardDays)}
                  className="field num mt-1"
                  inputMode="numeric"
                  max={31}
                  min={1}
                  name="dueDay"
                  onChange={event => setDueDay(event.target.value)}
                  placeholder="Ex.: 13"
                  type="number"
                  value={dueDay}
                />
              </label>
            </div>
            {errorText('cardDays')}
            <p className="-mt-1 text-[11px] text-finno-muted">
              Compras no dia do fechamento ou depois entram na fatura seguinte.
            </p>
          </>
        )}

        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
          <label className="block text-xs text-finno-muted">
            {isCard ? 'Valor devido na abertura' : 'Saldo inicial'}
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
          {isCard
            ? 'Quanto você já devia no cartão na data de abertura, sem as compras que vai lançar aqui. Deixe 0 se for lançar tudo.'
            : 'O saldo inicial é quanto havia na conta na data de abertura. Ele só entra no histórico a partir dessa data.'}
        </p>

        {!isCard && (
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1 text-xs text-finno-muted">Como este dinheiro conta</legend>
            <div className={`grid gap-1 rounded-lg border border-finno-line bg-finno-field p-1 ${isPot ? 'grid-cols-2' : 'grid-cols-3'}`}>
              {treatmentOptions.map(option => (
                <label
                  className={`grid min-h-10 cursor-pointer place-items-center rounded-md px-1 text-center text-[12px] leading-tight has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-finno-green min-[400px]:text-[13px] ${treatment === option.value ? 'bg-finno-raised font-semibold text-finno-ink' : 'text-finno-muted hover:text-finno-ink'}`}
                  key={option.value}
                >
                  <input
                    checked={treatment === option.value}
                    className="sr-only"
                    name="wealthTreatment"
                    onChange={() => setChosenTreatment(option.value)}
                    type="radio"
                    value={option.value}
                  />
                  {option.label}
                </label>
              ))}
            </div>
            {treatment !== null && <p className="text-[11px] text-finno-muted">{treatments.find(option => option.value === treatment)?.hint}</p>}
            {treatment === null && errors.treatment && <p className="text-xs text-finno-red" role="alert">{errors.treatment}</p>}
          </fieldset>
        )}

        {treatment === 'NET_WORTH_ONLY' && (
          <div className="flex flex-col gap-1 rounded-lg border border-finno-line bg-finno-field px-3 py-2.5">
            <label className="flex items-center gap-2.5 text-[13px] text-finno-ink">
              <input
                checked={emergencyReserve}
                className="size-4 accent-[var(--color-finno-green)]"
                name="emergencyReserve"
                onChange={event => setEmergencyReserve(event.target.checked)}
                type="checkbox"
              />
              É reserva de emergência
            </label>
            <p className="text-[11px] text-finno-muted">
              O saldo desta conta conta na meta de reserva, e as transferências para ela, na meta de poupança.
              Prefira algo com resgate rápido, como um CDB com liquidez diária. Lance os rendimentos como
              receita nesta conta.
            </p>
          </div>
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
            {submitting ? 'Salvando...' : editing ? 'Salvar alterações' : 'Criar conta'}
          </button>
        </div>
    </form>
  );
}
