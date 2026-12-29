import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import SidePanel from '../../../shared/components/SidePanel';
import { ErrorNote, LoadingNote } from '../../../shared/components/Status';
import { formatBRL } from '../../../shared/lib/format';
import { errorMessage, useAsync } from '../../../shared/lib/useAsync';
import type { Account } from '../../accounts/model/account';
import type { Category } from '../../finance/model';
import MovementMenu from '../../movements/components/MovementMenu';
import { deleteTransaction } from '../../transactions/api/transactionsApi';
import { deleteTransfer } from '../../transfers/api/transfersApi';
import { fetchLoans } from '../api/loansApi';
import { debtorsOf, type Loan, type LoanSettlement } from '../model/loan';
import SettleLoanForm from './SettleLoanForm';

type LoansPanelProps = {
  accounts: Account[];
  categories: Category[];
  /** Grava e recarrega as contas (`FinanceDataContext`). */
  runWrite: (write: () => Promise<unknown>) => Promise<void>;
  /** Muda depois de cada gravação (ADR 0016). */
  version: number;
  /** Avisa que começou outra gravação, para a tela tirar o aviso da anterior. */
  onWrite?: () => void;
  now?: string;
  timeZone: string;
};

/** "2026-12-29T13:20" → "29/12/2026". */
function dayOf(localDateTime: string): string {
  const [year, month, day] = localDateTime.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

/** Quem deve e quanto, com cada empréstimo em aberto; os quitados ficam recolhidos (ADR 0041). */
export default function LoansPanel({ accounts, categories, runWrite, version, onWrite, now, timeZone }: LoansPanelProps) {
  const loans = useAsync(fetchLoans, [version], 'Não foi possível carregar os empréstimos.');
  const [settling, setSettling] = useState<{ loan: Loan; kind: 'repay' | 'writeOff' } | null>(null);
  const [showSettled, setShowSettled] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const debtors = debtorsOf(loans.data ?? []);
  const settled = (loans.data ?? []).filter(loan => loan.outstandingCents === 0);

  async function run(write: () => Promise<void>, success: string, fallback: string): Promise<string> {
    onWrite?.();
    setNotice('');
    setError('');
    try {
      await runWrite(write);
      setNotice(success);
      return '';
    } catch (reason) {
      return errorMessage(reason, fallback);
    }
  }

  async function settle(write: () => Promise<void>): Promise<string> {
    const message = await run(write, settling?.kind === 'repay' ? 'Devolução registrada.' : 'Baixa registrada como despesa.', 'Não foi possível salvar.');
    if (!message) {
      setSettling(null);
    }
    return message;
  }

  const removeSettlement = async (settlement: LoanSettlement) => setError(await run(
    () => (settlement.type === 'REPAYMENT' ? deleteTransfer(settlement.id) : deleteTransaction(settlement.id)),
    settlement.type === 'REPAYMENT' ? 'Devolução excluída.' : 'Baixa excluída.',
    'Não foi possível excluir.',
  ));
  const removeLoan = async (loan: Loan) => setError(await run(
    () => deleteTransfer(loan.id), `Empréstimo a ${loan.person} excluído.`, 'Não foi possível excluir o empréstimo.',
  ));

  const loanRow = (loan: Loan) => {
    const open = loan.outstandingCents > 0;
    return (
      <li className="flex flex-col gap-2 border-t border-finno-line-soft px-3 py-2.5" key={loan.id}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium">{open ? loan.description ?? 'Empréstimo' : loan.person}</p>
            <p className="text-xs text-finno-muted">
              {!open && loan.description && `${loan.description} · `}{dayOf(loan.lentAt)} · saiu de {loan.accountLabel}
            </p>
          </div>
          <div className="text-right">
            <p className="num font-semibold">{formatBRL(open ? loan.outstandingCents : loan.amountCents)}</p>
            {open && loan.outstandingCents !== loan.amountCents && (
              <p className="num text-[11px] text-finno-muted">de {formatBRL(loan.amountCents)}</p>
            )}
          </div>
          {/* Com devoluções ou baixas, a API só exclui o empréstimo depois delas. */}
          {loan.settlements.length === 0 && (
            <MovementMenu installment={false} name={`empréstimo a ${loan.person}`} onDelete={() => void removeLoan(loan)} />
          )}
        </div>
        {loan.settlements.length > 0 && (
          <ul aria-label={`Devoluções e baixas de ${loan.person}`} className="flex flex-col border-l-2 border-finno-line pl-3 text-xs text-finno-muted">
            {loan.settlements.map(settlement => (
              <li className="flex items-center gap-2" key={settlement.id}>
                <span className="min-w-0 flex-1">
                  {settlement.type === 'REPAYMENT' ? `Devolveu em ${settlement.label}` : `Não volta · ${settlement.label}`}
                  <span> · {dayOf(settlement.occurredAt)}</span>
                </span>
                <span className={`num ${settlement.type === 'REPAYMENT' ? 'text-finno-ink' : 'text-finno-red'}`}>{formatBRL(settlement.amountCents)}</span>
                <MovementMenu
                  installment={false}
                  name={`${settlement.type === 'REPAYMENT' ? 'devolução' : 'baixa'} de ${loan.person}`}
                  onDelete={() => void removeSettlement(settlement)}
                />
              </li>
            ))}
          </ul>
        )}
        {open && (
          <div className="flex flex-wrap gap-2">
            <button
              className="h-9 rounded-lg bg-finno-green px-3 text-[13px] font-bold text-finno-green-ink hover:brightness-110"
              onClick={() => setSettling({ loan, kind: 'repay' })}
              type="button"
            >
              Recebi de volta
            </button>
            <button
              className="h-9 rounded-lg border border-finno-line px-3 text-[13px] text-finno-muted hover:bg-finno-raised hover:text-finno-ink"
              onClick={() => setSettling({ loan, kind: 'writeOff' })}
              type="button"
            >
              Não vou receber
            </button>
          </div>
        )}
      </li>
    );
  };

  return (
    <section aria-labelledby="loans-title" className="flex flex-col gap-2.5">
      <h3 className="text-[13px] font-semibold" id="loans-title">Quem te deve</h3>
      {loans.error && <ErrorNote message={loans.error} onRetry={loans.reload} />}
      {error && <ErrorNote message={error} />}
      <p aria-live="polite" className={notice ? 'text-xs text-finno-green' : 'sr-only'}>{notice}</p>
      {!loans.data && loans.loading && <LoadingNote>Carregando os empréstimos...</LoadingNote>}
      {loans.data && debtors.length === 0 && <p className="text-sm text-finno-muted">Ninguém te deve nada agora.</p>}

      {debtors.map(debtor => (
        <div className="rounded-lg border border-finno-line" key={debtor.person}>
          <div className="flex items-baseline gap-3 px-3 py-2.5">
            <h4 className="min-w-0 flex-1 truncate font-semibold">{debtor.person}</h4>
            <span className="num text-lg font-semibold">{formatBRL(debtor.outstandingCents)}</span>
          </div>
          <ul aria-label={`Empréstimos a ${debtor.person}`}>{debtor.loans.map(loanRow)}</ul>
        </div>
      ))}

      {settled.length > 0 && (
        <div className="rounded-lg border border-finno-line">
          <button
            aria-expanded={showSettled}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-finno-muted hover:bg-finno-raised"
            onClick={() => setShowSettled(value => !value)}
            type="button"
          >
            Quitados ({settled.length})
            <ChevronDown aria-hidden="true" className={`ml-auto transition-transform ${showSettled ? 'rotate-180' : ''}`} size={16} />
          </button>
          {showSettled && <ul aria-label="Empréstimos quitados">{settled.map(loanRow)}</ul>}
        </div>
      )}

      {settling && (
        <SidePanel
          description={settling.kind === 'repay'
            ? 'O dinheiro volta para a sua conta. Não conta como receita.'
            : 'O valor sai de “A receber” e passa a contar como despesa.'}
          onClose={() => setSettling(null)}
          title={settling.kind === 'repay' ? 'Recebi de volta' : 'Não vou receber'}
        >
          <SettleLoanForm
            accounts={accounts}
            categories={categories}
            kind={settling.kind}
            loan={settling.loan}
            now={now}
            onCancel={() => setSettling(null)}
            onSubmit={settle}
            timeZone={timeZone}
          />
        </SidePanel>
      )}
    </section>
  );
}
