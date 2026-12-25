import { useState, type ReactNode } from 'react';
import SidePanel from '../../../shared/components/SidePanel';
import { nowLocalDateTime } from '../../../shared/lib/dateTime';
import { formatDayMonth } from '../../../shared/lib/format';
import { errorMessage } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import TransactionForm from '../../transactions/components/TransactionForm';
import { realizeOccurrence, reopenOccurrence, skipOccurrence } from '../api/plannedApi';
import type { PlannedOccurrence } from '../model/planned';
import { occurrenceKey } from './OccurrenceList';

type OccurrenceActions = {
  /** Abre o painel de lançamento, já preenchido com o planejado. */
  realize: (occurrence: PlannedOccurrence) => void;
  skip: (occurrence: PlannedOccurrence) => Promise<void>;
  reopen: (occurrence: PlannedOccurrence) => Promise<void>;
  busyKey: string | null;
  notice: string;
  error: string;
  /** O painel lateral de lançamento, a pôr na tela. */
  panel: ReactNode;
};

/**
 * Ações sobre as ocorrências dos planejados (ADR 0026), usadas na visão geral e no Planejamento.
 * Lançar abre o formulário de transação preenchido: valor, conta e data podem ser ajustados antes
 * de gravar. Toda gravação recarrega as contas e as telas (ADR 0016).
 */
export function useOccurrenceActions({ now, timeZone }: { now?: string; timeZone: string }): OccurrenceActions {
  const { accounts, categories, runWrite } = useFinanceData();
  const [realizing, setRealizing] = useState<PlannedOccurrence | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const current = now ?? nowLocalDateTime();

  async function run(occurrence: PlannedOccurrence, write: () => Promise<unknown>, success: string, fallback: string) {
    setBusyKey(occurrenceKey(occurrence));
    setNotice('');
    setError('');
    try {
      await runWrite(write);
      setNotice(success);
    } catch (reason) {
      setError(errorMessage(reason, fallback));
    } finally {
      setBusyKey(null);
    }
  }

  // Uma ocorrência passada é lançada na data dela; uma de hoje ou futura, agora.
  const paidAtFor = (occurrence: PlannedOccurrence) =>
    occurrence.dueOn < current.slice(0, 10) ? `${occurrence.dueOn}T12:00` : current;

  const panel = realizing && (
    <SidePanel
      description={`Planejado para ${formatDayMonth(realizing.dueOn)}. Ajuste o valor, a conta ou a data se algo mudou.`}
      onClose={() => setRealizing(null)}
      title={realizing.type === 'ENTRADA' ? 'Lançar receita planejada' : 'Lançar despesa planejada'}
    >
      <TransactionForm
        accounts={accounts}
        categories={categories}
        initial={{
          type: realizing.type,
          amountCents: realizing.amountCents,
          description: realizing.description,
          categoryId: realizing.categoryId,
          accountId: realizing.accountId,
          paidAt: paidAtFor(realizing),
          installments: realizing.installments,
        }}
        key={occurrenceKey(realizing)}
        now={current}
        onCancel={() => setRealizing(null)}
        onSubmit={async input => {
          const target = realizing;
          try {
            await runWrite(() => realizeOccurrence(target, input));
            setRealizing(null);
            setError('');
            setNotice(`"${input.description}" foi lançado.`);
            return '';
          } catch (reason) {
            return errorMessage(reason, 'Não foi possível lançar o planejado.');
          }
        }}
        submitLabel="Lançar"
        timeZone={timeZone}
      />
    </SidePanel>
  );

  return {
    realize: occurrence => {
      setNotice('');
      setRealizing(occurrence);
    },
    skip: occurrence => run(
      occurrence,
      () => skipOccurrence(occurrence, timeZone),
      `"${occurrence.description}" de ${formatDayMonth(occurrence.dueOn)} foi pulado.`,
      'Não foi possível pular a ocorrência.',
    ),
    reopen: occurrence => run(
      occurrence,
      () => reopenOccurrence(occurrence),
      `"${occurrence.description}" de ${formatDayMonth(occurrence.dueOn)} voltou a ficar pendente.`,
      'Não foi possível desfazer o pulo.',
    ),
    busyKey,
    notice,
    error,
    panel,
  };
}
