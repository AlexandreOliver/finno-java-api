import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import MonthNavigator from '../../../shared/components/MonthNavigator';
import SidePanel from '../../../shared/components/SidePanel';
import { ErrorNote, LoadingNote } from '../../../shared/components/Status';
import { formatBRL } from '../../../shared/lib/format';
import { errorMessage, useAsync } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import { createGoal, deleteGoal, fetchGoalProgress, fetchGoals, updateGoal } from '../api/goalsApi';
import {
  describeGoal,
  describeValidity,
  formatGoalUnit,
  periodLabel,
  type Goal,
  type GoalChangeScope,
  type SaveGoalInput,
  type UpdateGoalInput,
} from '../model/goal';
import GoalForm from './GoalForm';
import GoalProgressList from './GoalProgressList';

type Panel = { kind: 'create' } | { kind: 'edit'; goal: Goal };

/**
 * As metas no Planejamento (ADR 0027), mês a mês: as que valem no mês escolhido, com a vigência de
 * cada uma. Criar, mudar e tirar a meta valem só no mês (ou ano) ou dele em diante.
 */
export default function GoalsPanel({ initialMonth, timeZone }: { initialMonth: string; timeZone: string }) {
  const { categories, version, runWrite } = useFinanceData();
  const [month, setMonth] = useState(initialMonth);
  const goals = useAsync(() => fetchGoals(month), [month, version], 'Não foi possível carregar as metas.');
  const progress = useAsync(() => fetchGoalProgress(month, timeZone), [month, timeZone, version], 'Não foi possível carregar o progresso das metas.');
  const goalById = new Map((goals.data ?? []).map(goal => [goal.id, goal]));
  const [panel, setPanel] = useState<Panel | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function save(input: SaveGoalInput | UpdateGoalInput): Promise<string> {
    const editing = panel?.kind === 'edit' ? panel.goal : null;
    try {
      await runWrite(() => (editing ? updateGoal(editing.id, input as UpdateGoalInput) : createGoal(input as SaveGoalInput)));
      setPanel(null);
      setError('');
      setNotice(editing ? 'Meta atualizada.' : 'Meta criada.');
      return '';
    } catch (reason) {
      return errorMessage(reason, 'Não foi possível salvar a meta.');
    }
  }

  async function remove(goal: Goal, scope: GoalChangeScope) {
    setConfirmingId(null);
    const unit = formatGoalUnit(goal.period, month);
    try {
      await runWrite(() => deleteGoal(goal.id, month, scope));
      setError('');
      setNotice(
        scope === 'ONLY_THIS'
          ? `"${describeGoal(goal)}" não vale mais em ${unit}.`
          : scope === 'FROM_THIS'
            ? `"${describeGoal(goal)}" foi encerrada a partir de ${unit}.`
            : `"${describeGoal(goal)}" foi excluída de todos os períodos.`,
      );
    } catch (reason) {
      setNotice('');
      setError(errorMessage(reason, 'Não foi possível excluir a meta.'));
    }
  }

  const icon = 'grid size-7 place-items-center rounded-md';
  const removeOption = 'h-8 rounded-md border border-finno-line px-2.5 text-xs font-medium hover:bg-finno-raised';
  return (
    <section aria-labelledby="goals-title" className="panel flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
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
      <div className="-mx-1 flex items-center justify-center">
        <MonthNavigator month={month} onChange={value => {
          setNotice('');
          setConfirmingId(null);
          setMonth(value);
        }} />
      </div>
      {error && <ErrorNote message={error} />}
      <p aria-live="polite" className={notice ? 'text-xs text-finno-green' : 'sr-only'}>{notice}</p>
      {goals.error && <ErrorNote message={goals.error} onRetry={goals.reload} />}
      {progress.error && <ErrorNote message={progress.error} onRetry={progress.reload} />}
      {!goals.data && goals.loading && <LoadingNote>Carregando as metas...</LoadingNote>}
      {goals.data && goals.data.length === 0 && (
        <p className="text-sm text-finno-muted">
          Nenhuma meta vale neste mês. Defina um teto de gasto ou um mínimo de receita, por categoria ou no total; ela continua nos meses seguintes até você mudar. O progresso aparece na visão geral.
        </p>
      )}
      {goals.data && goals.data.length > 0 && progress.data && (
        <GoalProgressList
          cards
          footer={row => {
            const goal = goalById.get(row.goalId);
            if (!goal) {
              return null;
            }
            return (
              <>
                <div className="mt-auto flex items-center gap-2 pt-1.5">
                  <span className="text-[11px] text-finno-muted">
                    {goal.type === 'SAIDA' ? 'No máximo' : 'Pelo menos'} {periodLabel(goal.period)}, {describeValidity(goal)}
                  </span>
                  <span className="-my-1 -mr-1.5 ml-auto inline-flex shrink-0 items-center">
                    <button
                      aria-label={`Editar a meta ${describeGoal(goal)}`}
                      className={`${icon} text-finno-muted hover:bg-finno-raised hover:text-finno-ink`}
                      onClick={() => {
                        setNotice('');
                        setConfirmingId(null);
                        setPanel({ kind: 'edit', goal });
                      }}
                      type="button"
                    >
                      <Pencil aria-hidden="true" size={14} />
                    </button>
                    <button
                      aria-expanded={confirmingId === goal.id}
                      aria-label={`Tirar a meta ${describeGoal(goal)}`}
                      className={`${icon} text-finno-muted hover:bg-finno-raised hover:text-finno-red`}
                      onClick={() => setConfirmingId(confirmingId === goal.id ? null : goal.id)}
                      type="button"
                    >
                      <Trash2 aria-hidden="true" size={14} />
                    </button>
                  </span>
                </div>
                {confirmingId === goal.id && (
                  <div aria-label={`Tirar a meta ${describeGoal(goal)}`} className="mt-2 flex flex-wrap gap-1.5" role="group">
                    <button className={removeOption} onClick={() => void remove(goal, 'ONLY_THIS')} type="button">
                      Tirar só de {formatGoalUnit(goal.period, month)}
                    </button>
                    <button className={removeOption} onClick={() => void remove(goal, 'FROM_THIS')} type="button">
                      Encerrar a partir de {formatGoalUnit(goal.period, month)}
                    </button>
                    <button className={`${removeOption} text-finno-red`} onClick={() => void remove(goal, 'ALL')} type="button">
                      Excluir de vez
                    </button>
                    <button className="h-8 rounded-md px-2.5 text-xs text-finno-muted hover:bg-finno-raised" onClick={() => setConfirmingId(null)} type="button">
                      Cancelar
                    </button>
                  </div>
                )}
              </>
            );
          }}
          goals={progress.data}
          label="Metas"
        />
      )}
      {panel && (
        <SidePanel
          description="Lançamentos contam pela data da compra; uma compra parcelada conta cada parcela no mês dela."
          onClose={() => setPanel(null)}
          title={panel.kind === 'edit' ? 'Editar meta' : 'Nova meta'}
        >
          <GoalForm
            categories={categories}
            month={month}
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
