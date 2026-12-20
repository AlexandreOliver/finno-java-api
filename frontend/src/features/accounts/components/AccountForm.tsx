import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import type { AccountType, CreateAccountInput } from '../model/account';

interface AccountFormProps {
  isSubmitting: boolean;
  feedback: string;
  feedbackType: 'error' | 'success';
  onSubmit: (input: CreateAccountInput) => Promise<boolean>;
}

export default function AccountForm({
  isSubmitting,
  feedback,
  feedbackType,
  onSubmit,
}: AccountFormProps) {
  const [type, setType] = useState<AccountType>('CASH');
  const [label, setLabel] = useState('');
  const [institutionName, setInstitutionName] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0.00');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const created = await onSubmit({
      label,
      type,
      institutionName: type === 'BANK' ? institutionName : null,
      openingBalance: Number(openingBalance.replace(',', '.')),
    });
    if (created) {
      setLabel('');
      setInstitutionName('');
      setOpeningBalance('0.00');
    }
  }

  return (
    <section className="h-fit rounded-lg border border-finno-border bg-white p-6 shadow-[0_20px_60px_-36px_rgba(12,63,49,0.2)]">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-lg bg-finno-green-soft text-finno-green">
          <Plus aria-hidden="true" size={20} />
        </span>
        <div>
          <h2 className="font-display text-xl text-finno-green-deep">Adicionar carteira ou conta</h2>
          <p className="mt-1 text-sm text-finno-muted">Informe onde guarda seu dinheiro.</p>
        </div>
      </div>

      <form aria-busy={isSubmitting} className="mt-5 flex flex-col gap-4" onSubmit={handleSubmit}>
        <label className="text-sm font-semibold">
          Tipo
          <select
            className="mt-2 h-11 w-full rounded-md border border-finno-border bg-finno-canvas px-3 text-base font-normal focus:border-finno-green focus:outline-none"
            onChange={event => setType(event.target.value as AccountType)}
            value={type}
          >
            <option value="CASH">Dinheiro físico</option>
            <option value="BANK">Conta bancária</option>
          </select>
        </label>

        <label className="text-sm font-semibold">
          Identificação
          <input
            className="mt-2 h-11 w-full rounded-md border border-finno-border bg-finno-canvas px-3 text-base font-normal focus:border-finno-green focus:outline-none"
            maxLength={100}
            onChange={event => setLabel(event.target.value)}
            placeholder={type === 'CASH' ? 'Ex.: Carteira' : 'Ex.: Conta corrente'}
            required
            value={label}
          />
        </label>

        {type === 'BANK' && (
          <label className="text-sm font-semibold">
            Banco
            <input
              autoComplete="organization"
              className="mt-2 h-11 w-full rounded-md border border-finno-border bg-finno-canvas px-3 text-base font-normal focus:border-finno-green focus:outline-none"
              maxLength={120}
              onChange={event => setInstitutionName(event.target.value)}
              placeholder="Ex.: Banco do Brasil"
              required
              value={institutionName}
            />
          </label>
        )}

        <label className="text-sm font-semibold">
          Saldo atual
          <span className="relative mt-2 block">
            <span className="absolute inset-y-0 left-3 flex items-center text-sm font-normal text-finno-muted">R$</span>
            <input
              className="h-11 w-full rounded-md border border-finno-border bg-finno-canvas pl-10 pr-3 text-base font-normal focus:border-finno-green focus:outline-none"
              max="21474836.47"
              min="-21474836.48"
              onChange={event => setOpeningBalance(event.target.value)}
              required
              step="0.01"
              type="number"
              value={openingBalance}
            />
          </span>
        </label>

        <button
          className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-finno-green px-5 text-sm font-bold text-white transition-colors hover:bg-finno-green-deep disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? 'Salvando...' : 'Adicionar'}
        </button>
      </form>

      <p
        aria-live="polite"
        className={`mt-4 min-h-5 text-sm ${feedbackType === 'success' ? 'text-finno-positive' : 'text-finno-negative'}`}
        role={feedback ? (feedbackType === 'error' ? 'alert' : 'status') : undefined}
      >
        {feedback}
      </p>
    </section>
  );
}
