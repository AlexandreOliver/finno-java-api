import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ChevronRight } from 'lucide-react';
import { ErrorNote } from '../../../shared/components/Status';
import { formatBRL, formatShortMonth, parseAmountToCents } from '../../../shared/lib/format';
import { errorMessage } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import { simulate } from '../api/analysisApi';
import { criterionTitle, describeItem, type SimulationInput, type SimulationOption, type SimulationResult } from '../model/analysis';

const MAX_AMOUNT_CENTS = 2_147_483_647;
const MAX_INSTALLMENTS = 24;

/** "2027-03" → "mar/2027". */
export function shortMonthYear(yearMonth: string): string {
  return `${formatShortMonth(yearMonth)}/${yearMonth.slice(0, 4)}`;
}

type SimulatorPanelProps = {
  /** Data de hoje, "2026-12-25". */
  today: string;
  timeZone: string;
};

function OptionStatus({ option, recommended }: { option: SimulationOption; recommended: boolean }) {
  if (recommended) {
    return <span className="whitespace-nowrap rounded-full bg-finno-green px-2 py-0.5 text-[11px] font-semibold text-finno-green-ink">Recomendada</span>;
  }
  if (!option.passesRequired) {
    return <span className="whitespace-nowrap rounded-full border border-finno-red/40 px-2 py-0.5 text-[11px] text-finno-red">Descartada</span>;
  }
  if (option.usesReserve) {
    return <span className="whitespace-nowrap rounded-full border border-finno-yellow/40 px-2 py-0.5 text-[11px] text-finno-yellow">Usa a reserva</span>;
  }
  if (option.newDesirableFailures > 0) {
    return (
      <span className="whitespace-nowrap rounded-full border border-finno-yellow/40 px-2 py-0.5 text-[11px] text-finno-yellow">
        {option.newDesirableFailures} {option.newDesirableFailures === 1 ? 'desejável falha' : 'desejáveis falham'}
      </span>
    );
  }
  return <span className="whitespace-nowrap rounded-full border border-finno-green/40 px-2 py-0.5 text-[11px] text-finno-green">Cumpre tudo</span>;
}

/**
 * Simulador de compra (ADR 0028): testa a compra em 1x, 2x, 3x... contra os critérios, nos meses
 * do atual até o fim das parcelas, e recomenda o número de parcelas. Nada é gravado.
 */
export default function SimulatorPanel({ today, timeZone }: SimulatorPanelProps) {
  const { accounts, categories, version } = useFinanceData();
  const expenseCategories = categories.filter(category => category.appliesTo === 'SAIDA');
  const firstCard = accounts.find(account => account.type === 'CREDIT_CARD');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [cashAmount, setCashAmount] = useState('');
  const [chosenAccountId, setAccountId] = useState('');
  const [chosenCategoryId, setCategoryId] = useState('');
  // Sem escolha (ou com uma que sumiu), o cartão e a primeira categoria de despesa.
  const accountId = accounts.some(account => account.id === chosenAccountId) ? chosenAccountId : firstCard?.id ?? accounts[0]?.id ?? '';
  const categoryId = expenseCategories.some(category => category.id === chosenCategoryId)
    ? chosenCategoryId
    : expenseCategories[0]?.id ?? '';
  const [date, setDate] = useState(today);
  const [maxInstallments, setMaxInstallments] = useState(12);
  const [fieldError, setFieldError] = useState('');
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [lastInput, setLastInput] = useState<SimulationInput | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const isCard = accounts.find(account => account.id === accountId)?.type === 'CREDIT_CARD';

  async function run(input: SimulationInput) {
    setRunning(true);
    setError('');
    try {
      const next = await simulate(input, timeZone);
      setResult(next);
      setLastInput(input);
      setOpen(next.recommendedInstallments);
    } catch (caught) {
      setError(errorMessage(caught, 'Não foi possível simular a compra.'));
    } finally {
      setRunning(false);
    }
  }

  // Critérios, planejados e lançamentos mudam o resultado: refaz a última simulação.
  const firstVersion = useRef(version);
  useEffect(() => {
    if (version !== firstVersion.current && lastInput) {
      void run(lastInput);
    }
  }, [version]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountCents = parseAmountToCents(amount);
    if (amountCents === null || amountCents <= 0 || amountCents > MAX_AMOUNT_CENTS) {
      setFieldError('Informe o valor total da compra, como 500,00.');
      return;
    }
    let cashAmountCents: number | null = null;
    if (isCard && cashAmount.trim()) {
      cashAmountCents = parseAmountToCents(cashAmount);
      if (cashAmountCents === null || cashAmountCents <= 0 || cashAmountCents > amountCents) {
        setFieldError('O preço à vista precisa ser maior que zero e no máximo o valor total.');
        return;
      }
    }
    if (!accountId || !categoryId || !date) {
      setFieldError('Escolha o local, a categoria e a data.');
      return;
    }
    setFieldError('');
    void run({
      description: description.trim() || null,
      amountCents,
      cashAmountCents,
      accountId,
      categoryId,
      date,
      maxInstallments: isCard ? Math.min(maxInstallments, amountCents) : 1,
    });
  }

  const recommended = result?.options.find(option => option.installments === result.recommendedInstallments);

  return (
    <section aria-labelledby="simulator-title" className="panel flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-2.5">
        <h2 className="text-sm font-semibold" id="simulator-title">Simular uma compra</h2>
        <span className="text-xs text-finno-muted">o valor, onde e até quantas parcelas testar</span>
      </div>
      <form aria-busy={running} className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,180px),1fr))] gap-3" noValidate onSubmit={handleSubmit}>
        <label className="block text-xs text-finno-muted">
          O que é
          <input className="field mt-1" name="description" onChange={event => setDescription(event.target.value)} placeholder="Relógio" value={description} />
        </label>
        <label className="block text-xs text-finno-muted">
          Valor total
          <input
            aria-invalid={Boolean(fieldError)}
            className="field num mt-1"
            inputMode="decimal"
            name="amount"
            onChange={event => setAmount(event.target.value)}
            placeholder="500,00"
            value={amount}
          />
        </label>
        <label className="block text-xs text-finno-muted">
          Onde
          <select className="field mt-1" name="account" onChange={event => setAccountId(event.target.value)} value={accountId}>
            {accounts.map(account => (
              <option key={account.id} value={account.id}>{account.label}</option>
            ))}
          </select>
        </label>
        <label className="block text-xs text-finno-muted">
          Categoria
          <select className="field mt-1" name="category" onChange={event => setCategoryId(event.target.value)} value={categoryId}>
            {expenseCategories.map(category => (
              <option key={category.id} value={category.id}>{category.label}</option>
            ))}
          </select>
        </label>
        <label className="block text-xs text-finno-muted">
          Data da compra
          <input className="field mt-1" name="date" onChange={event => setDate(event.target.value)} type="date" value={date} />
        </label>
        {isCard && (
          <>
            <label className="block text-xs text-finno-muted">
              Testar até
              <select className="field mt-1" name="maxInstallments" onChange={event => setMaxInstallments(Number(event.target.value))} value={maxInstallments}>
                {Array.from({ length: MAX_INSTALLMENTS }, (_, index) => index + 1).map(count => (
                  <option key={count} value={count}>{count}x</option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-finno-muted">
              Preço à vista (opcional)
              <input
                className="field num mt-1"
                inputMode="decimal"
                name="cashAmount"
                onChange={event => setCashAmount(event.target.value)}
                placeholder="com desconto"
                value={cashAmount}
              />
            </label>
          </>
        )}
        <div className="flex items-end">
          <button
            className="h-11 w-full rounded-lg bg-finno-green font-bold text-finno-green-ink hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={running}
            type="submit"
          >
            {running ? 'Simulando...' : 'Simular'}
          </button>
        </div>
      </form>
      {!isCard && accounts.length > 0 && (
        <p className="-mt-1 text-[11px] text-finno-muted">Fora do cartão, a compra é à vista. Escolha um cartão para testar parcelas.</p>
      )}
      {fieldError && <p className="text-xs text-finno-red" role="alert">{fieldError}</p>}
      {error && <ErrorNote message={error} />}

      {result && (
        <div aria-live="polite" className="flex flex-col gap-2">
          {recommended ? (
            <p className="rounded-lg border border-finno-green/40 bg-[#16362a] px-3 py-2.5 text-sm">
              <strong className="text-finno-green">
                {recommended.installments === 1 ? 'À vista' : `${recommended.installments}x`} de {formatBRL(recommended.firstInstallmentCents)}
              </strong>{' '}
              é a melhor opção: {recommended.newDesirableFailures === 0
                ? 'cumpre todos os critérios'
                : `cumpre os obrigatórios, com ${recommended.newDesirableFailures} ${recommended.newDesirableFailures === 1 ? 'falha desejável' : 'falhas desejáveis'}`}
              {recommended.installments > 1 ? `, até ${shortMonthYear(recommended.lastMonth)}` : ''}.
            </p>
          ) : (
            <p className="rounded-lg border border-finno-red/40 bg-[#3a1f1c] px-3 py-2.5 text-sm text-finno-red">
              Nenhuma opção cumpre os critérios obrigatórios. Veja abaixo o que falha em cada uma.
            </p>
          )}
          {recommended?.usesReserve && (
            <p className="rounded-lg border border-finno-yellow/40 bg-finno-yellow/10 px-3 py-2.5 text-sm text-finno-yellow">
              Atenção: esta compra só cabe usando a reserva ou os investimentos. {result.options.length > 1 ? 'Nenhuma opção que cumpre os critérios obrigatórios evita isso.' : ''}
            </p>
          )}
          <p className="text-[11px] text-finno-muted">
            Avaliado de {shortMonthYear(result.fromMonth)} a {shortMonthYear(result.toMonth)}. Sem juros, o total é o mesmo em qualquer número de parcelas; muda quando o dinheiro sai.
          </p>
          <ul aria-label="Opções de parcelamento" className="flex flex-col">
            {result.options.map(option => {
              const expanded = open === option.installments;
              const id = `simulation-option-${option.installments}`;
              return (
                <li className="border-b border-finno-line-soft last:border-b-0" key={option.installments}>
                  <button
                    aria-controls={id}
                    aria-expanded={expanded}
                    className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-md px-1 py-2 text-left hover:bg-finno-raised/60"
                    onClick={() => setOpen(expanded ? null : option.installments)}
                    type="button"
                  >
                    <span className="flex min-w-[9rem] flex-1 items-center gap-1.5">
                      <ChevronRight aria-hidden="true" className={`shrink-0 text-finno-muted transition-transform ${expanded ? 'rotate-90' : ''}`} size={16} />
                      <span className="num w-9 text-[13px] font-semibold">{option.installments}x</span>
                      <span className="num text-xs">{formatBRL(option.firstInstallmentCents)}</span>
                    </span>
                    <span className="num text-right text-xs">
                      <span className="block text-[10px] uppercase tracking-wide text-finno-muted">Menor disponível</span>
                      <span className={option.minAvailableCents < 0 ? 'text-finno-red' : 'text-finno-ink'}>
                        {formatBRL(option.minAvailableCents)} <span className="text-finno-muted">em {formatShortMonth(option.minAvailableMonth)}</span>
                      </span>
                    </span>
                    <span className="flex w-full justify-end sm:w-36">
                      <OptionStatus option={option} recommended={option.installments === result.recommendedInstallments} />
                    </span>
                  </button>
                  {expanded && (
                    <div className="flex flex-col gap-1.5 pb-2.5 pl-6 text-xs" id={id}>
                      <span className="text-finno-muted">
                        {option.installments === 1
                          ? `Total de ${formatBRL(option.amountCents)} em ${shortMonthYear(option.lastMonth)}.`
                          : `${option.installments} parcelas de ${formatBRL(option.installmentCents)}${option.firstInstallmentCents !== option.installmentCents ? ` (a primeira de ${formatBRL(option.firstInstallmentCents)})` : ''}, total de ${formatBRL(option.amountCents)}, até ${shortMonthYear(option.lastMonth)}.`}
                      </span>
                      <span className="text-finno-muted">
                        Menor patrimônio: {formatBRL(option.minBalanceCents)} em {shortMonthYear(option.minBalanceMonth)}.
                      </span>
                      {option.usesReserve && (
                        <span className="text-finno-yellow">
                          {option.minAvailableCents < 0
                            ? `Só cabe usando a reserva ou os investimentos: faltam ${formatBRL(-option.minAvailableCents)} no disponível em ${shortMonthYear(option.minAvailableMonth)}.`
                            : 'Sai de uma conta da reserva ou de investimentos.'}
                        </span>
                      )}
                      {option.savingsCutCents > 0 && (
                        <span className="text-finno-yellow">
                          Com esta compra, você guardaria {formatBRL(option.savingsCutCents)} a menos da meta de poupança até {shortMonthYear(result.toMonth)}.
                        </span>
                      )}
                      {option.failures.length === 0 ? (
                        <span className="text-finno-green">Nenhum critério passa a falhar com esta compra.</span>
                      ) : (
                        <ul className="flex flex-col gap-1">
                          {option.failures.map((failure, index) => (
                            <li className={failure.required ? 'text-finno-red' : 'text-finno-yellow'} key={`${failure.month}-${failure.criterionId}-${index}`}>
                              <span className="font-medium">{shortMonthYear(failure.month)} · {criterionTitle[failure.kind]}</span>
                              {failure.label ? ` (${failure.label})` : ''}: <span className="num">{describeItem(failure.kind, failure)}</span>
                              <span className="text-finno-muted"> · {failure.required ? 'obrigatório' : 'desejável'}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {option.existingFailures > 0 && (
                        <span className="text-finno-muted">
                          {option.existingFailures} {option.existingFailures === 1 ? 'falha já existia' : 'falhas já existiam'} sem a compra e não {option.existingFailures === 1 ? 'conta' : 'contam'} contra esta opção.
                        </span>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
