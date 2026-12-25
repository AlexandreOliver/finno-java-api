import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import SidePanel from '../../../shared/components/SidePanel';
import { ErrorNote, LoadingNote } from '../../../shared/components/Status';
import { errorMessage } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import { createCriterion, deleteCriterion, updateCriterion } from '../api/analysisApi';
import { criterionTitle, describeCriterion, type Criterion, type SaveCriterionInput } from '../model/analysis';
import CriterionForm from './CriterionForm';

type CriteriaPanelProps = {
  criteria: Criterion[] | null;
  loading: boolean;
  error: string;
  onRetry: () => void;
};

type Panel = { kind: 'create' } | { kind: 'edit'; criterion: Criterion };

/** Selo de peso do critério. */
export function WeightBadge({ required }: { required: boolean }) {
  return (
    <span className={`shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] ${
      required ? 'border-finno-red/40 text-finno-red' : 'border-finno-yellow/40 text-finno-yellow'
    }`}
    >
      {required ? 'Obrigatório' : 'Desejável'}
    </span>
  );
}

/**
 * Critérios da análise (ADR 0028): a lista, com o peso de cada um, e o painel lateral para criar e
 * editar. Gravar recarrega a projeção e a simulação.
 */
export default function CriteriaPanel({ criteria, loading, error, onRetry }: CriteriaPanelProps) {
  const { accounts, runWrite } = useFinanceData();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const cards = accounts.filter(account => account.type === 'CREDIT_CARD');

  async function save(input: SaveCriterionInput): Promise<string | null> {
    try {
      if (panel?.kind === 'edit') {
        await runWrite(() => updateCriterion(panel.criterion.id, input));
        setNotice(`"${criterionTitle[input.kind]}" foi alterado.`);
      } else {
        await runWrite(() => createCriterion(input));
        setNotice(`"${criterionTitle[input.kind]}" foi criado.`);
      }
      setPanel(null);
      return null;
    } catch (caught) {
      return errorMessage(caught, 'Não foi possível salvar o critério.');
    }
  }

  async function remove(criterion: Criterion) {
    setConfirmingId(null);
    try {
      await runWrite(() => deleteCriterion(criterion.id));
      setActionError('');
      setNotice(`"${criterionTitle[criterion.kind]}" foi excluído.`);
    } catch (caught) {
      setActionError(errorMessage(caught, 'Não foi possível excluir o critério.'));
    }
  }

  const icon = 'grid size-8 place-items-center rounded-md text-finno-muted hover:bg-finno-raised';

  return (
    <section aria-labelledby="criteria-title" className="panel flex min-w-0 flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-semibold" id="criteria-title">Critérios</h2>
        <button
          className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-semibold text-finno-green hover:bg-finno-raised"
          onClick={() => {
            setNotice('');
            setPanel({ kind: 'create' });
          }}
          type="button"
        >
          <Plus aria-hidden="true" size={15} /> Novo critério
        </button>
      </div>
      <p className="text-xs text-finno-muted">
        Regras que a projeção e o simulador testam mês a mês. <strong className="font-semibold text-finno-red">Obrigatórias</strong> descartam
        uma opção de compra; <strong className="font-semibold text-finno-yellow">desejáveis</strong> só tiram pontos.
      </p>
      <p aria-live="polite" className={notice ? 'text-xs text-finno-green' : 'sr-only'}>{notice}</p>
      {actionError && <ErrorNote message={actionError} />}
      {error && <ErrorNote message={error} onRetry={onRetry} />}
      {!criteria && loading && <LoadingNote>Carregando os critérios...</LoadingNote>}
      {criteria && criteria.length === 0 && (
        <p className="text-sm text-finno-muted">
          Nenhum critério ainda. Comece com uma <strong className="text-finno-ink">sobra mínima</strong> de R$ 0,00 para nunca fechar um mês no vermelho.
        </p>
      )}
      {criteria && criteria.length > 0 && (
        <ul aria-label="Critérios" className="flex flex-col divide-y divide-finno-line-soft">
          {criteria.map(criterion => (
            <li className="py-2.5" key={criterion.id}>
              <div className="flex items-start gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{criterionTitle[criterion.kind]}</span>
                  <span className="block text-xs text-finno-muted">{describeCriterion(criterion)}</span>
                </span>
                <WeightBadge required={criterion.required} />
                <span className="-my-1 -mr-1.5 flex shrink-0">
                  <button
                    aria-label={`Editar o critério ${criterionTitle[criterion.kind]}`}
                    className={`${icon} hover:text-finno-ink`}
                    onClick={() => {
                      setNotice('');
                      setConfirmingId(null);
                      setPanel({ kind: 'edit', criterion });
                    }}
                    type="button"
                  >
                    <Pencil aria-hidden="true" size={14} />
                  </button>
                  <button
                    aria-expanded={confirmingId === criterion.id}
                    aria-label={`Excluir o critério ${criterionTitle[criterion.kind]}`}
                    className={`${icon} hover:text-finno-red`}
                    onClick={() => setConfirmingId(confirmingId === criterion.id ? null : criterion.id)}
                    type="button"
                  >
                    <Trash2 aria-hidden="true" size={14} />
                  </button>
                </span>
              </div>
              {confirmingId === criterion.id && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-finno-muted">Excluir este critério?</span>
                  <button
                    className="h-8 rounded-md border border-finno-line px-2.5 text-xs font-medium text-finno-red hover:bg-finno-raised"
                    onClick={() => void remove(criterion)}
                    type="button"
                  >
                    Excluir
                  </button>
                  <button className="h-8 rounded-md px-2.5 text-xs text-finno-muted hover:bg-finno-raised" onClick={() => setConfirmingId(null)} type="button">
                    Cancelar
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {panel && criteria && (
        <SidePanel
          description="A avaliação é feita mês a mês, com o que já foi lançado e os planejados pendentes."
          onClose={() => setPanel(null)}
          title={panel.kind === 'edit' ? 'Editar critério' : 'Novo critério'}
        >
          <CriterionForm
            cards={cards}
            criteria={criteria}
            editing={panel.kind === 'edit' ? panel.criterion : undefined}
            onCancel={() => setPanel(null)}
            onSubmit={save}
          />
        </SidePanel>
      )}
    </section>
  );
}
