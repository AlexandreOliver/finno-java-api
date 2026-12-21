import { useState, type FormEvent } from 'react';
import { parseAmountToCents } from '../../../shared/lib/format';
import { accountKindLabel, type AccountInput, type AccountKind } from '../../finance/model';

type AccountFormProps = {
  onSubmit: (input: AccountInput) => void;
};

type Errors = Partial<Record<'label' | 'openingBalance', string>>;

const kinds: AccountKind[] = ['CHECKING', 'SAVINGS', 'CASH'];

/** Aceita valores negativos ("-150,00"): o saldo de uma conta pode ser negativo. */
function parseSignedAmount(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) {
    return 0;
  }
  const negative = trimmed.startsWith('-');
  const cents = parseAmountToCents(negative ? trimmed.slice(1) : trimmed);
  return cents === null ? null : negative ? -cents : cents;
}

export default function AccountForm({ onSubmit }: AccountFormProps) {
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<AccountKind>('CHECKING');
  const [institutionName, setInstitutionName] = useState('');
  const [openingBalance, setOpeningBalance] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const openingBalanceCents = parseSignedAmount(openingBalance);
    const nextErrors: Errors = {};
    if (!label.trim()) {
      nextErrors.label = 'Dê um nome para a conta.';
    }
    if (openingBalanceCents === null) {
      nextErrors.openingBalance = 'Informe um valor válido, como 1.250,00 ou -80,00.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || openingBalanceCents === null) {
      setStatus('');
      return;
    }

    onSubmit({
      label: label.trim(),
      kind,
      institutionName: kind === 'CASH' ? null : institutionName.trim() || null,
      openingBalanceCents,
    });
    setLabel('');
    setInstitutionName('');
    setOpeningBalance('');
    setStatus('Conta criada.');
  }

  return (
    <section aria-labelledby="account-form-title" className="panel flex-[1_1_300px] self-start">
      <h2 className="text-sm font-semibold" id="account-form-title">Nova conta</h2>
      <form className="mt-3 flex flex-col gap-3" noValidate onSubmit={handleSubmit}>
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
        {errors.label && <span className="-mt-2 text-xs text-finno-red" id="label-error">{errors.label}</span>}

        <div aria-label="Tipo da conta" className="grid grid-cols-3 gap-1 rounded-lg border border-finno-line bg-finno-field p-1" role="group">
          {kinds.map(option => (
            <button
              aria-pressed={kind === option}
              className={`h-10 rounded-md text-[13px] ${kind === option ? 'bg-finno-raised font-semibold text-finno-ink' : 'text-finno-muted hover:text-finno-ink'}`}
              key={option}
              onClick={() => setKind(option)}
              type="button"
            >
              {accountKindLabel[option]}
            </button>
          ))}
        </div>

        {kind !== 'CASH' && (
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
        {errors.openingBalance && (
          <span className="-mt-2 text-xs text-finno-red" id="openingBalance-error">{errors.openingBalance}</span>
        )}

        <button className="mt-1 h-11 rounded-lg bg-finno-green font-bold text-finno-green-ink hover:brightness-110" type="submit">
          Criar conta
        </button>
        <p aria-live="polite" className="min-h-4 text-xs text-finno-green">{status}</p>
      </form>
    </section>
  );
}
