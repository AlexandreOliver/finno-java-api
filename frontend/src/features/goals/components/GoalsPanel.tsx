import { useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import SidePanel from '../../../shared/components/SidePanel';
import { ErrorNote, LoadingNote } from '../../../shared/components/Status';
import { formatBRL } from '../../../shared/lib/format';
import { errorMessage, useAsync } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import { createGoal, deleteGoal, fetchGoals, updateGoal } from '../api/goalsApi';
import { describeGoal, periodLabel, type Goal, type SaveGoalInput } from '../model/goal';
import GoalForm from './GoalForm';

type Panel = { kind: 'create' } | { kind: 'edit'; goal: Goal };

/** As metas no Planejamento (ADR 0027): lista, criação e edição no painel lateral, exclusão. */
export default function GoalsPanel() {
  const { categories, version, runWrite } = useFinanceData();
  const goals = useAsync(fetchGoals, [version], 'Não foi possível carregar as metas.');
  const [panel, setPanel] = useState<Panel | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function save(input: SaveGoalInput): Promise<string> {
    const editing = panel?.kind === 'edit' ? panel.goal : null;
    try {
      await runWrite(() => (editing ? updateGoal(editing.id, input) : createGoal(input)));
      setPanel(null);
      setError('');
      setNotice(editing ? 'Meta atualizada.' : 'Meta criada.');
      return '';
    } catch (reason) {
      return errorMessage(reason, 'Não foi possível salvar a meta.');
    }
  }

  async function remove(goal: Goal) {
    setConfirmingId(null);
    try {
      await runWrite(() => deleteGoal(goal.id));
      setError('');
      setNotice(`A meta "${describeGoal(goal)}" foi excluída.`);
    } catch (reason) {
      setNotice('');
      setError(errorMessage(reason, 'Não foi possível excluir a meta.'));
    }
  }

  const icon = 'grid size-8 place-items-center rounded-md';
  return (
    <section aria-labelledby="goals-title" className="panel flex min-w-0 flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-semibold" id="goals-title">Metas</h2>
        <button
          className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold text-finno-green hover:bg-finno-green/15"
          onClick={() => {
            setNotice('');
            setPanel({ kind: 'create' });
          }}
          type="button"
        >
          <Plus aria-hidden="true" size={14} />
          Nova meta
        </button>
      </div>
      {error && <ErrorNote message={error} />}
      <p aria-live="polite" className={notice ? 'text-xs text-finno-green' : 'sr-only'}>{notice}</p>
      {goals.error && <ErrorNote message={goals.error} onRetry={goals.reload} />}
      {!goals.data && goals.loading && <LoadingNote>Carregando as metas...</LoadingNote>}
      {goals.data && goals.data.length === 0 && (
        <p className="text-sm text-finno-muted">
          Defina um teto de gasto ou um mínimo de receita, por categoria ou no total. O progresso aparece na visão geral.
        </p>
      )}
      {goals.data && goals.data.length > 0 && (
        <ul aria-label="Metas" className="flex flex-col divide-y divide-finno-line-soft">
          {goals.data.map(goal => (
            <li className="flex items-center gap-2 py-2" key={goal.id}>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{describeGoal(goal)}</span>
                <span className="block text-xs text-finno-muted">
                  {goal.type === 'SAIDA' ? 'no máximo' : 'pelo menos'} {periodLabel(goal.period)}
                </span>
              </span>
              <span className={`num font-medium ${goal.type === 'ENTRADA' ? 'text-finno-green' : ''}`}>{formatBRL(goal.amountCents)}</span>
              {confirmingId === goal.id ? (
                <span className="inline-flex items-center gap-1">
                  <button aria-label={`Confirmar exclusão da meta ${describeGoal(goal)}`} className={`${icon} text-finno-red hover:bg-finno-red/15`} onClick={() => void remove(goal)} type="button">
                    <Check aria-hidden="true" size={15} />
                  </button>
                  <button aria-label="Cancelar exclusão" className={`${icon} text-finno-muted hover:bg-finno-raised`} onClick={() => setConfirmingId(null)} type="button">
                    <X aria-hidden="true" size={15} />
                  </button>
                </span>
              ) : (
                <span className="inline-flex items-center">
                  <button
                    aria-label={`Editar a meta ${describeGoal(goal)}`}
                    className={`${icon} text-finno-muted hover:bg-finno-raised hover:text-finno-ink`}
                    onClick={() => {
                      setNotice('');
                      setPanel({ kind: 'edit', goal });
                    }}
                    type="button"
                  >
                    <Pencil aria-hidden="true" size={14} />
                  </button>
                  <button aria-label={`Excluir a meta ${describeGoal(goal)}`} className={`${icon} text-finno-muted hover:bg-finno-raised hover:text-finno-red`} onClick={() => setConfirmingId(goal.id)} type="button">
                    <Trash2 aria-hidden="true" size={14} />
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {panel && (
        <SidePanel
          description="Lançamentos contam pela data; uma compra parcelada conta cada parcela no mês dela."
          onClose={() => setPanel(null)}
          title={panel.kind === 'edit' ? 'Editar meta' : 'Nova meta'}
        >
          <GoalForm
            categories={categories}
            editing={panel.kind === 'edit' ? panel.goal : null}
            key={panel.kind === 'edit' ? panel.goal.id : 'new'}
            onCancel={() => setPanel(null)}
            onSubmit={save}
          />
        </SidePanel>
      )}
    </section>
  );
}
