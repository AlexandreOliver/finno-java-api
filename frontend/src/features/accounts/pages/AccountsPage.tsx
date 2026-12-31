import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeftRight, ChevronLeft, ChevronRight, EllipsisVertical, HandCoins, Plus } from 'lucide-react';
import SidePanel from '../../../shared/components/SidePanel';
import { ErrorNote, LoadingNote } from '../../../shared/components/Status';
import { browserTimeZone, nowLocalDateTime } from '../../../shared/lib/dateTime';
import { formatBRL, formatMonthLabel, formatShortMonth } from '../../../shared/lib/format';
import { errorMessage, useAsync } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import { accountDetail, type Account, type CreateAccountInput, type SaveTransferInput, type UpdateAccountInput } from '../../finance/model';
import type { MovementType } from '../../movements/model/movement';
import { fetchAccountBalanceHistory } from '../../overview/api/summaryApi';
import TransferForm from '../../transfers/components/TransferForm';
import AccountBalanceBars from '../components/AccountBalanceBars';
import AccountTypeIcon from '../components/AccountTypeIcon';
import AccountForm from '../components/AccountForm';
import BalanceSummary from '../components/BalanceSummary';
import CardInvoices from '../components/CardInvoices';
import { isOutsideNetWorth, moneyAccounts, netWorthAccounts, type CardInvoice } from '../model/account';
import { createLoan } from '../../loans/api/loansApi';
import LoanForm from '../../loans/components/LoanForm';
import LoansPanel from '../../loans/components/LoansPanel';
import type { SaveLoanInput } from '../../loans/model/loan';

/** Filtros com que a tela de Transações abre a partir daqui. */
/** `month` nulo abre todo o período; ausente, o mês atual. */
export type TransactionsFilters = { month?: string | null; accountId?: string; categoryId?: string; type?: MovementType };

type AccountsPageProps = {
  /** Data e hora local de agora; injetável para testes. */
  now?: string;
  timeZone?: string;
  /** Abre a tela de Transações já filtrada. */
  onSeeTransactions?: (filters: TransactionsFilters) => void;
};

/** Transferência já preenchida para pagar uma fatura do cartão (ADR 0025). */
type InvoicePayment = { sourceId?: string; targetId: string; amountCents: number; description: string };

type Panel = { kind: 'create' } | { kind: 'edit'; account: Account } | { kind: 'transfer'; payment?: InvoicePayment } | { kind: 'loan' };

/** Escolhe a conta de empréstimos sem saber o id: ela só passa a existir no primeiro (ADR 0041). */
const RECEIVABLE = 'RECEIVABLE';

/** "2026-06-15" → "15/06/2026". */
function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

/** Valor com sinal; zero fica sem sinal. */
function signedOrZero(cents: number): string {
  return cents === 0 ? formatBRL(0) : formatBRL(cents, { signed: true });
}


/**
 * Contas à esquerda e a conta em foco à direita, com o saldo no fim de cada mês do ano e os
 * números do mês escolhido (ADR 0022). Formulários abrem no painel lateral. As transferências
 * aparecem na tela de Transações, misturadas a receitas e despesas.
 */
export default function AccountsPage({ now, timeZone = browserTimeZone(), onSeeTransactions }: AccountsPageProps) {
  const { accounts, version, categories, createAccount, updateAccount, deleteAccount, createTransfer, runWrite } = useFinanceData();
  const today = (now ?? nowLocalDateTime()).slice(0, 10);
  const currentYear = Number(today.slice(0, 4));
  const [selectedId, setSelectedId] = useState<string | null>(accounts[0]?.id ?? null);
  const [year, setYear] = useState(currentYear);
  const [pickedMonth, setPickedMonth] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [transferSubmitting, setTransferSubmitting] = useState(false);
  const [transferError, setTransferError] = useState('');
  const history = useAsync(
    () => fetchAccountBalanceHistory(year, timeZone),
    [year, timeZone, version],
    'Não foi possível carregar o histórico das contas.',
  );

  const selected = accounts.find(account => account.id === selectedId || (selectedId === RECEIVABLE && account.type === RECEIVABLE)) ?? accounts[0] ?? null;
  const accountHistory = selected && history.data?.year === year
    ? history.data.accounts.find(entry => entry.accountId === selected.id)
    : undefined;
  const points = accountHistory?.points ?? [];
  const point = points.find(entry => entry.month === pickedMonth) ?? points[points.length - 1];
  const openedMonth = selected?.openedOn.slice(0, 7) ?? '';
  const beforeOpening = point ? point.month < openedMonth : false;

  async function run(action: () => Promise<void>, success: string, fallback: string): Promise<string> {
    try {
      await action();
      setNotice(success);
      setActionError('');
      return '';
    } catch (reason) {
      return errorMessage(reason, fallback);
    }
  }

  async function handleCreate(input: CreateAccountInput): Promise<string> {
    const error = await run(() => createAccount(input), `"${input.label}" foi criada.`, 'Não foi possível criar a conta.');
    if (!error) {
      setPanel(null);
    }
    return error;
  }

  async function handleUpdate(id: string, input: UpdateAccountInput): Promise<string> {
    const error = await run(() => updateAccount(id, input), 'Conta atualizada.', 'Não foi possível salvar a conta.');
    if (!error) {
      setPanel(null);
    }
    return error;
  }

  async function handleDelete(account: Account) {
    const error = await run(
      () => deleteAccount(account.id),
      `"${account.label}" foi excluída.`,
      'Não foi possível excluir a conta. Ela precisa estar com saldo zero e sem lançamentos.',
    );
    if (error) {
      setNotice('');
      setActionError(error);
    } else {
      setSelectedId(null);
    }
  }

  async function handleTransfer(input: SaveTransferInput): Promise<boolean> {
    setTransferSubmitting(true);
    try {
      await createTransfer(input);
      setTransferError('');
      setNotice('Transferência registrada.');
      setActionError('');
      setPanel(null);
      return true;
    } catch (reason) {
      setTransferError(errorMessage(reason, 'Não foi possível registrar a transferência.'));
      return false;
    } finally {
      setTransferSubmitting(false);
    }
  }

  async function handleLoan(input: SaveLoanInput): Promise<string> {
    const error = await run(() => runWrite(() => createLoan(input)), `Empréstimo a ${input.person} registrado.`, 'Não foi possível registrar o empréstimo.');
    if (!error) {
      setPanel(null);
      setSelectedId(RECEIVABLE);
    }
    return error;
  }

  function payInvoice(card: Account, invoice: CardInvoice) {
    openPanel({
      kind: 'transfer',
      payment: {
        sourceId: netWorthAccounts(accounts).find(account => account.type === 'BANK')?.id
          ?? netWorthAccounts(accounts).find(account => account.type !== 'CREDIT_CARD')?.id,
        targetId: card.id,
        amountCents: invoice.totalCents - invoice.paidCents,
        description: `Fatura de ${formatMonthLabel(invoice.month).toLowerCase()}`,
      },
    });
  }

  function openPanel(next: Panel) {
    setNotice('');
    setTransferError('');
    setPanel(next);
  }

  const onPhone = 'max-sm:flex-1 max-sm:justify-center max-sm:px-2 max-sm:[&>svg]:hidden';
  const outlineButton = `${onPhone} inline-flex h-10 items-center gap-2 rounded-lg border border-finno-line bg-finno-panel px-3.5 font-semibold hover:bg-finno-raised`;
  const greenButton = `${onPhone} inline-flex h-10 items-center gap-2 rounded-lg bg-finno-green px-3.5 font-bold text-finno-green-ink hover:brightness-110`;
  const shortMonth = point ? formatShortMonth(point.month) : '';
  const canTransfer = netWorthAccounts(accounts).length > 0 && moneyAccounts(accounts).length >= 2;
  const transfersNet = point ? point.transfersInCents - point.transfersOutCents : 0;

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <h1 className="text-[22px] font-semibold">Contas</h1>
        <div className="ml-auto flex gap-2 max-sm:w-full">
          {canTransfer && (
            <button className={outlineButton} onClick={() => openPanel({ kind: 'transfer' })} type="button">
              <ArrowLeftRight aria-hidden="true" size={16} />
              Transferir
            </button>
          )}
          {netWorthAccounts(accounts).length > 0 && (
            <button className={outlineButton} onClick={() => openPanel({ kind: 'loan' })} type="button">
              <HandCoins aria-hidden="true" size={16} />
              Emprestar
            </button>
          )}
          <button className={greenButton} onClick={() => openPanel({ kind: 'create' })} type="button">
            <Plus aria-hidden="true" size={16} />
            Nova conta
          </button>
        </div>
      </div>

      <BalanceSummary accounts={accounts} />

      {actionError && <ErrorNote message={actionError} />}
      <p aria-live="polite" className={notice ? 'text-xs text-finno-green' : 'sr-only'}>{notice}</p>

      {accounts.length === 0 ? (
        <p className="rounded-[10px] border border-dashed border-finno-line p-6 text-sm text-finno-muted">
          Nenhuma conta cadastrada. Use <strong className="text-finno-ink">Nova conta</strong> para criar a primeira.
        </p>
      ) : (
        <div className="flex flex-wrap items-start gap-3.5">
          <ul aria-label="Suas contas" className="flex min-w-0 flex-[1_1_240px] flex-col gap-2 lg:max-w-[280px]">
            {accounts.map(account => {
              const active = account.id === selected?.id;
              return (
                <li key={account.id}>
                  <button
                    aria-current={active ? 'true' : undefined}
                    className={`flex w-full flex-col gap-0.5 rounded-[10px] border p-3 text-left ${
                      active ? 'border-finno-green bg-finno-raised' : 'border-finno-line bg-finno-panel hover:bg-finno-raised'
                    }`}
                    onClick={() => {
                      setSelectedId(account.id);
                      setActionError('');
                    }}
                    type="button"
                  >
                    <span className="flex gap-3">
                      <span className="min-w-0 truncate font-semibold">{account.label}</span>
                      <span className={`num ml-auto font-semibold ${account.balanceCents < 0 ? 'text-finno-red' : ''}`}>
                        {formatBRL(account.balanceCents)}
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5 text-xs text-finno-muted"><AccountTypeIcon type={account.type} />{accountDetail(account)}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          {selected && (
            <section aria-labelledby="account-focus-title" className="panel flex min-w-0 flex-[999_1_520px] flex-col gap-3">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
                <h2 className="text-lg font-semibold" id="account-focus-title">{selected.label}</h2>
                <div className="ml-auto flex items-center gap-1.5">
                  <YearSelector
                    max={currentYear}
                    min={Math.min(Number(selected.openedOn.slice(0, 4)), currentYear)}
                    onChange={next => {
                      setYear(next);
                      setPickedMonth(null);
                    }}
                    year={year}
                  />
                  <AccountMenu
                    account={selected}
                    key={selected.id}
                    onDelete={() => void handleDelete(selected)}
                    onEdit={selected.type === RECEIVABLE ? undefined : () => openPanel({ kind: 'edit', account: selected })}
                  />
                </div>
              </div>

              {selected.type === 'CREDIT_CARD' && (
                <CardInvoices
                  card={selected}
                  key={selected.id}
                  onPay={canTransfer ? invoice => payInvoice(selected, invoice) : undefined}
                  timeZone={timeZone}
                  version={version}
                />
              )}

              {selected.type === RECEIVABLE && (
                <LoansPanel accounts={accounts} categories={categories} now={now} onWrite={() => setNotice('')} runWrite={runWrite} timeZone={timeZone} version={version} />
              )}

              {history.error && <ErrorNote message={history.error} onRetry={history.reload} />}
              {!accountHistory && history.loading && <LoadingNote>Carregando o histórico...</LoadingNote>}
              {history.data && history.data.year === year && !accountHistory && !history.loading && (
                <p className="text-sm text-finno-muted">Não há histórico desta conta em {year}.</p>
              )}

              {point && accountHistory && (
                <>
                  <dl aria-label={`Números de ${formatMonthLabel(point.month).toLowerCase()}`} className="flex flex-wrap gap-2">
                    <Kpi label={`Saldo no fim de ${shortMonth}`}>
                      {beforeOpening ? <span className="text-finno-muted">—</span> : formatBRL(point.balanceCents)}
                    </Kpi>
                    <Kpi label={`Entradas em ${shortMonth}`} tone="text-finno-green">{signedOrZero(point.revenueCents)}</Kpi>
                    <Kpi label={`Saídas em ${shortMonth}`} tone="text-finno-red">{signedOrZero(-point.expenseCents)}</Kpi>
                    <Kpi
                      action={onSeeTransactions && (
                        <button
                          className="self-start text-[11px] text-finno-green hover:underline"
                          onClick={() => onSeeTransactions({ month: point.month, accountId: selected.id, type: 'TRANSFERENCIA' })}
                          type="button"
                        >
                          ver em Transações
                        </button>
                      )}
                      label={`Transferências em ${shortMonth}`}
                      tone="text-finno-muted"
                    >
                      {signedOrZero(transfersNet)}
                    </Kpi>
                  </dl>

                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                    <h3 className="text-[13px] font-semibold">Variação do saldo em cada mês</h3>
                    <span className="text-xs text-finno-muted">escolha um mês para ver os números dele acima</span>
                    {onSeeTransactions && (
                      <button
                        className="ml-auto text-[13px] font-semibold text-finno-green hover:underline"
                        onClick={() => onSeeTransactions({ month: point.month, accountId: selected.id })}
                        type="button"
                      >
                        Ver transações desta conta
                      </button>
                    )}
                  </div>
                  <AccountBalanceBars
                    onSelect={setPickedMonth}
                    openedMonth={openedMonth}
                    points={points}
                    selectedMonth={point.month}
                  />
                  {points.some(entry => entry.month < openedMonth) && (
                    <p className="text-xs text-finno-muted">— : a conta ainda não existia (aberta em {formatDate(selected.openedOn)}).</p>
                  )}
                </>
              )}
            </section>
          )}
        </div>
      )}

      {panel?.kind === 'create' && (
        <SidePanel onClose={() => setPanel(null)} title="Nova conta">
          <AccountForm onCancel={() => setPanel(null)} onCreate={handleCreate} onUpdate={handleUpdate} today={today} />
        </SidePanel>
      )}
      {panel?.kind === 'edit' && (
        <SidePanel onClose={() => setPanel(null)} title="Editar conta">
          <AccountForm editing={panel.account} onCancel={() => setPanel(null)} onCreate={handleCreate} onUpdate={handleUpdate} today={today} />
        </SidePanel>
      )}
      {panel?.kind === 'loan' && (
        <SidePanel
          description="Sai do disponível e fica em “A receber”. Não conta como despesa, e a devolução não conta como receita."
          onClose={() => setPanel(null)}
          title="Emprestar dinheiro"
        >
          <LoanForm
            accounts={accounts}
            initialAccountId={selected?.id}
            now={now}
            onCancel={() => setPanel(null)}
            onSubmit={handleLoan}
            timeZone={timeZone}
          />
        </SidePanel>
      )}
      {panel?.kind === 'transfer' && (
        <SidePanel
          description={panel.payment
            ? 'Paga a fatura com uma transferência para o cartão. Não conta como despesa: as compras já contaram.'
            : 'Move dinheiro entre suas contas. Só conta como despesa quando vai para uma conta fora do patrimônio.'}
          onClose={() => setPanel(null)}
          title={panel.payment ? 'Pagar fatura' : 'Nova transferência'}
        >
          <TransferForm
            accounts={accounts}
            categories={categories}
            feedback={transferError}
            feedbackType="error"
            initialAmountCents={panel.payment?.amountCents}
            initialDescription={panel.payment?.description}
            initialSourceId={panel.payment ? panel.payment.sourceId : selected?.id}
            initialTargetId={panel.payment?.targetId ?? (selected && isOutsideNetWorth(selected) ? selected.id : undefined)}
            isSubmitting={transferSubmitting}
            now={now}
            onCancel={() => setPanel(null)}
            onSubmit={handleTransfer}
            timeZone={timeZone}
          />
        </SidePanel>
      )}
    </>
  );
}

function Kpi({ label, tone = 'text-finno-ink', action, children }: { label: string; tone?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-[1_1_130px] flex-col rounded-lg border border-finno-line p-2.5">
      <dt className="text-xs text-finno-muted">{label}</dt>
      <dd className={`num mt-0.5 font-semibold ${tone}`}>{children}</dd>
      {action}
    </div>
  );
}

function YearSelector({ year, min, max, onChange }: { year: number; min: number; max: number; onChange: (year: number) => void }) {
  const arrow = 'grid size-8 place-items-center rounded-md text-finno-muted hover:bg-finno-raised hover:text-finno-ink disabled:opacity-30 disabled:hover:bg-transparent';
  return (
    <div aria-label="Ano" className="flex items-center rounded-lg border border-finno-line bg-finno-field p-0.5" role="group">
      <button aria-label="Ano anterior" className={arrow} disabled={year <= min} onClick={() => onChange(year - 1)} type="button">
        <ChevronLeft aria-hidden="true" size={16} />
      </button>
      <span aria-live="polite" className="num px-2 font-semibold">{year}</span>
      <button aria-label="Próximo ano" className={arrow} disabled={year >= max} onClick={() => onChange(year + 1)} type="button">
        <ChevronRight aria-hidden="true" size={16} />
      </button>
    </div>
  );
}

/** Botão "⋮" com os dados de abertura e as ações de editar e excluir a conta. */
function AccountMenu({ account, onEdit, onDelete }: { account: Account; onEdit?: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    function close(event: MouseEvent | KeyboardEvent) {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setConfirming(false);
      }
    }
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const item = 'h-9 w-full rounded-md px-2.5 text-left text-[13px] hover:bg-finno-raised';

  return (
    <div className="relative" ref={rootRef}>
      <button
        aria-controls="account-menu"
        aria-expanded={open}
        aria-label={`Mais opções de ${account.label}`}
        className="grid size-[38px] place-items-center rounded-lg border border-finno-line hover:bg-finno-raised"
        onClick={() => {
          setOpen(value => !value);
          setConfirming(false);
        }}
        type="button"
      >
        <EllipsisVertical aria-hidden="true" size={18} />
      </button>
      {open && (
        <div
          className="absolute right-0 top-11 z-30 flex w-64 flex-col gap-1 rounded-[10px] border border-finno-line bg-finno-panel p-2 shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
          id="account-menu"
        >
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 px-2.5 pb-2 pt-1 text-xs">
            <dt className="text-finno-muted">Aberta em</dt>
            <dd className="num text-right">{formatDate(account.openedOn)}</dd>
            <dt className="text-finno-muted">Saldo inicial</dt>
            <dd className="num text-right">{formatBRL(account.openingBalanceCents)}</dd>
          </dl>
          <div className="border-t border-finno-line-soft pt-1">
            {confirming ? (
              <div className="flex flex-col gap-2 p-1.5">
                <p className="text-xs text-finno-muted">
                  Excluir "{account.label}"? Só contas com saldo zero e sem lançamentos podem ser excluídas.
                </p>
                <div className="flex gap-1.5">
                  <button
                    aria-label={`Confirmar exclusão de ${account.label}`}
                    className="h-9 flex-1 rounded-md bg-finno-red/15 text-xs font-semibold text-finno-red hover:bg-finno-red/25"
                    onClick={() => {
                      setOpen(false);
                      setConfirming(false);
                      onDelete();
                    }}
                    type="button"
                  >
                    Excluir
                  </button>
                  <button className="h-9 flex-1 rounded-md text-xs text-finno-muted hover:text-finno-ink" onClick={() => setConfirming(false)} type="button">
                    Cancelar
                  </button>
                </div>
              </div>
            ) : (
              <>
                {onEdit && (
                  <button
                    className={item}
                    onClick={() => {
                      setOpen(false);
                      onEdit();
                    }}
                    type="button"
                  >
                    Editar conta
                  </button>
                )}
                <button className={`${item} text-finno-red`} onClick={() => setConfirming(true)} type="button">
                  Excluir conta
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
