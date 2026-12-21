import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { ErrorNote, LoadingNote } from '../../../shared/components/Status';
import { formatBRL } from '../../../shared/lib/format';
import { errorMessage, useAsync } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import { accountTypeLabel, type Account, type CreateAccountInput, type SaveTransferInput, type Transfer, type UpdateAccountInput } from '../../finance/model';
import { fetchMonthlySummary } from '../../overview/api/summaryApi';
import { fetchTransfers } from '../../transfers/api/transfersApi';
import TransferForm from '../../transfers/components/TransferForm';
import TransferList from '../../transfers/components/TransferList';
import AccountForm from '../components/AccountForm';
import BalanceSummary from '../components/BalanceSummary';

type AccountsPageProps = {
  /** Mês usado para a variação de cada conta, como "2026-12". */
  month: string;
  /** Data e hora local de agora; injetável para testes. */
  now?: string;
  timeZone?: string;
};

/** "2026-06-15" → "15/06/2026". */
function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

export default function AccountsPage({ month, now, timeZone }: AccountsPageProps) {
  const { accounts, version, createAccount, updateAccount, deleteAccount, createTransfer, deleteTransfer } = useFinanceData();
  const summary = useAsync(() => fetchMonthlySummary(month), [month, version], 'Não foi possível carregar a variação do mês.');
  const transfers = useAsync(fetchTransfers, [version], 'Não foi possível carregar as transferências.');
  const [editing, setEditing] = useState<Account | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [transferSubmitting, setTransferSubmitting] = useState(false);
  const [transferFeedback, setTransferFeedback] = useState<{ text: string; type: 'error' | 'success' }>({ text: '', type: 'success' });
  const [deletingTransferId, setDeletingTransferId] = useState<string | null>(null);

  const total = accounts.reduce((sum, account) => sum + account.balanceCents, 0);
  const changeById = new Map(summary.data?.accounts.map(entry => [entry.accountId, entry.changeCents]));
  const today = now?.slice(0, 10);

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

  const handleCreate = (input: CreateAccountInput) =>
    run(() => createAccount(input), '', 'Não foi possível criar a conta.');

  const handleUpdate = async (id: string, input: UpdateAccountInput) => {
    const error = await run(() => updateAccount(id, input), 'Conta atualizada.', 'Não foi possível salvar a conta.');
    if (!error) {
      setEditing(null);
    }
    return error;
  };

  async function handleDelete(account: Account) {
    setConfirmingId(null);
    setBusyId(account.id);
    const error = await run(
      () => deleteAccount(account.id),
      `"${account.label}" foi excluída.`,
      'Não foi possível excluir a conta. Ela precisa estar com saldo zero e sem lançamentos.',
    );
    setBusyId(null);
    if (error) {
      setNotice('');
      setActionError(error);
    } else if (editing?.id === account.id) {
      setEditing(null);
    }
  }

  async function handleTransfer(input: SaveTransferInput): Promise<boolean> {
    setTransferSubmitting(true);
    try {
      await createTransfer(input);
      setTransferFeedback({ text: 'Transferência registrada.', type: 'success' });
      return true;
    } catch (reason) {
      setTransferFeedback({ text: errorMessage(reason, 'Não foi possível registrar a transferência.'), type: 'error' });
      return false;
    } finally {
      setTransferSubmitting(false);
    }
  }

  async function handleDeleteTransfer(transfer: Transfer) {
    setDeletingTransferId(transfer.id);
    try {
      await deleteTransfer(transfer.id);
      setTransferFeedback({ text: 'Transferência excluída.', type: 'success' });
    } catch (reason) {
      setTransferFeedback({ text: errorMessage(reason, 'Não foi possível excluir a transferência.'), type: 'error' });
    } finally {
      setDeletingTransferId(null);
    }
  }

  const iconButton = 'grid size-9 place-items-center rounded-md text-finno-muted hover:bg-finno-raised hover:text-finno-ink disabled:opacity-50';

  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <h1 className="text-[22px] font-semibold">Contas</h1>
        <p className="num text-[13px] text-finno-muted">
          {accounts.length} {accounts.length === 1 ? 'conta' : 'contas'} · saldo total{' '}
          <span className="text-finno-ink">{formatBRL(total)}</span>
        </p>
      </div>

      <BalanceSummary accounts={accounts} />

      {actionError && <ErrorNote message={actionError} />}
      <p aria-live="polite" className={notice ? 'text-xs text-finno-green' : 'sr-only'}>{notice}</p>
      {summary.error && <ErrorNote message={summary.error} onRetry={summary.reload} />}

      <div className="flex flex-wrap items-start gap-3.5">
        <ul aria-label="Suas contas" className="grid flex-[999_1_560px] grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))] gap-3">
          {accounts.length === 0 && (
            <li className="rounded-[10px] border border-dashed border-finno-line p-6 text-sm text-finno-muted">
              Nenhuma conta cadastrada. Crie a primeira ao lado.
            </li>
          )}
          {accounts.map(account => {
            const changeCents = changeById.get(account.id) ?? 0;
            return (
              <li className={`panel flex flex-col gap-3 ${editing?.id === account.id ? 'border-finno-green' : ''}`} key={account.id}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{account.label}</p>
                    <p className="text-xs text-finno-muted">
                      {[accountTypeLabel[account.type], account.institutionName].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  {confirmingId === account.id ? (
                    <span className="inline-flex items-center gap-1">
                      <button
                        aria-label={`Confirmar exclusão de ${account.label}`}
                        className="h-9 rounded-md bg-finno-red/15 px-2.5 text-xs font-semibold text-finno-red hover:bg-finno-red/25"
                        onClick={() => void handleDelete(account)}
                        type="button"
                      >
                        Excluir
                      </button>
                      <button className="h-9 rounded-md px-2 text-xs text-finno-muted hover:text-finno-ink" onClick={() => setConfirmingId(null)} type="button">
                        Cancelar
                      </button>
                    </span>
                  ) : (
                    <span className="inline-flex gap-0.5">
                      <button
                        aria-label={`Editar ${account.label}`}
                        className={iconButton}
                        onClick={() => {
                          setEditing(account);
                          setNotice('');
                        }}
                        type="button"
                      >
                        <Pencil aria-hidden="true" size={15} />
                      </button>
                      <button
                        aria-label={`Excluir ${account.label}`}
                        className={iconButton}
                        disabled={busyId === account.id}
                        onClick={() => {
                          setConfirmingId(account.id);
                          setActionError('');
                        }}
                        title={account.balanceCents === 0 ? undefined : 'Só contas com saldo zero e sem lançamentos podem ser excluídas'}
                        type="button"
                      >
                        <Trash2 aria-hidden="true" size={15} />
                      </button>
                    </span>
                  )}
                </div>
                <p className={`num text-2xl font-semibold ${account.balanceCents < 0 ? 'text-finno-red' : ''}`}>{formatBRL(account.balanceCents)}</p>
                <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs">
                  <span className="text-finno-muted">
                    Aberta em {formatDate(account.openedOn)} com {formatBRL(account.openingBalanceCents)}
                  </span>
                  {summary.data && (
                    <span className={`num ${changeCents > 0 ? 'text-finno-green' : changeCents < 0 ? 'text-finno-red' : 'text-finno-muted'}`}>
                      {changeCents === 0 ? 'Sem variação no mês' : `${formatBRL(changeCents, { signed: true })} no mês`}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        <AccountForm
          editing={editing}
          key={editing?.id ?? 'new'}
          onCancelEdit={() => setEditing(null)}
          onCreate={handleCreate}
          onUpdate={handleUpdate}
          today={today}
        />
      </div>

      <section aria-labelledby="transfers-title" className="flex flex-col gap-3">
        <h2 className="text-base font-semibold" id="transfers-title">Transferências</h2>
        <div className="flex flex-wrap items-start gap-3.5">
          <div className="flex-[999_1_560px]">
            {transfers.error && <ErrorNote message={transfers.error} onRetry={transfers.reload} />}
            {!transfers.data && transfers.loading ? (
              <LoadingNote>Carregando transferências...</LoadingNote>
            ) : (
              <TransferList
                deletingId={deletingTransferId}
                isLoading={false}
                onDelete={transfer => void handleDeleteTransfer(transfer)}
                transfers={transfers.data ?? []}
              />
            )}
          </div>
          <div className="flex-[1_1_300px]">
            {accounts.length < 2 ? (
              <p className="panel text-sm text-finno-muted">Cadastre pelo menos duas contas para transferir entre elas.</p>
            ) : (
              <TransferForm
                accounts={accounts}
                feedback={transferFeedback.text}
                feedbackType={transferFeedback.type}
                isSubmitting={transferSubmitting}
                now={now}
                onSubmit={handleTransfer}
                timeZone={timeZone}
              />
            )}
          </div>
        </div>
      </section>
    </>
  );
}
