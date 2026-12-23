import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { ErrorNote } from '../../../shared/components/Status';
import { errorMessage } from '../../../shared/lib/useAsync';
import { useFinanceData } from '../../finance/FinanceDataContext';
import type { Category, CreateCategoryInput, TransactionType } from '../../finance/model';
import CategoryForm from '../components/CategoryForm';

const groups: { type: TransactionType; title: string }[] = [
  { type: 'SAIDA', title: 'Despesas' },
  { type: 'ENTRADA', title: 'Receitas' },
];

/**
 * Categorias do sistema e do usuário (ADR 0008). As do usuário podem ser excluídas enquanto
 * nenhuma transação as usar; as padrão, nunca. Não há edição.
 */
export default function CategoriesPage() {
  const { categories, createCategory, deleteCategory } = useFinanceData();
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');

  const customCount = categories.filter(category => category.custom).length;

  async function handleCreate(input: CreateCategoryInput): Promise<string> {
    try {
      await createCategory(input);
      setActionError('');
      setNotice('');
      return '';
    } catch (reason) {
      return errorMessage(reason, 'Não foi possível criar a categoria.');
    }
  }

  async function handleDelete(category: Category) {
    setConfirmingId(null);
    setBusyId(category.id);
    try {
      await deleteCategory(category.id);
      setActionError('');
      setNotice(`"${category.label}" foi excluída.`);
    } catch (reason) {
      setNotice('');
      setActionError(errorMessage(reason, 'Não foi possível excluir a categoria.'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <h1 className="text-[22px] font-semibold">Categorias</h1>
        <p className="text-[13px] text-finno-muted">
          {customCount === 0 ? 'Nenhuma criada por você' : `${customCount} ${customCount === 1 ? 'criada' : 'criadas'} por você`}
          {' · '}as padrão valem para todos
        </p>
      </div>

      {actionError && <ErrorNote message={actionError} />}
      <p aria-live="polite" className={notice ? 'text-xs text-finno-green' : 'sr-only'}>{notice}</p>

      <div className="flex flex-wrap items-start gap-3.5">
        <div className="flex min-w-0 flex-[999_1_560px] flex-wrap items-start gap-3.5">
          {groups.map(group => {
            const items = categories.filter(category => category.appliesTo === group.type);
            return (
              <section aria-labelledby={`categories-${group.type}`} className="panel min-w-0 flex-[1_1_260px]" key={group.type}>
                <h2 className="text-sm font-semibold" id={`categories-${group.type}`}>{group.title}</h2>
                <ul aria-label={`Categorias de ${group.title.toLowerCase()}`} className="mt-2 flex flex-col divide-y divide-finno-line-soft">
                  {items.map(category => (
                    <li className="flex items-center gap-3 py-2.5" key={category.id}>
                      <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: category.color }} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{category.label}</p>
                        {category.description && <p className="truncate text-xs text-finno-muted">{category.description}</p>}
                      </div>
                      {!category.custom ? (
                        <span className="shrink-0 rounded-full border border-finno-line px-2 py-0.5 text-[11px] text-finno-muted">Padrão</span>
                      ) : confirmingId === category.id ? (
                        <span className="inline-flex shrink-0 items-center gap-1">
                          <button
                            aria-label={`Confirmar exclusão de ${category.label}`}
                            className="h-9 rounded-md bg-finno-red/15 px-2.5 text-xs font-semibold text-finno-red hover:bg-finno-red/25"
                            onClick={() => void handleDelete(category)}
                            type="button"
                          >
                            Excluir
                          </button>
                          <button className="h-9 rounded-md px-2 text-xs text-finno-muted hover:text-finno-ink" onClick={() => setConfirmingId(null)} type="button">
                            Cancelar
                          </button>
                        </span>
                      ) : (
                        <button
                          aria-label={`Excluir ${category.label}`}
                          className="grid size-9 shrink-0 place-items-center rounded-md text-finno-muted hover:bg-finno-raised hover:text-finno-ink disabled:opacity-50"
                          disabled={busyId === category.id}
                          onClick={() => {
                            setConfirmingId(category.id);
                            setActionError('');
                          }}
                          title="Só categorias sem transações podem ser excluídas"
                          type="button"
                        >
                          <Trash2 aria-hidden="true" size={15} />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>

        <CategoryForm onCreate={handleCreate} />
      </div>
    </>
  );
}
