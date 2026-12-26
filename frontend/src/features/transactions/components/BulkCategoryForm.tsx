import { useState } from 'react';
import type { Category, TransactionType } from '../../finance/model';
import type { Movement } from '../../movements/model/movement';

type BulkCategoryFormProps = {
  categories: Category[];
  selected: Movement[];
  saving: boolean;
  onCancel: () => void;
  onConfirm: (category: Category) => void;
};

const groups: { type: TransactionType; label: string }[] = [
  { type: 'SAIDA', label: 'Despesas' },
  { type: 'ENTRADA', label: 'Receitas' },
];

const nouns: Record<Movement['type'], [string, string]> = {
  SAIDA: ['despesa', 'despesas'],
  ENTRADA: ['receita', 'receitas'],
  TRANSFERENCIA: ['transferência', 'transferências'],
};

/** Quantos lançamentos há de um tipo; parcelas da mesma compra são um só. */
function countOf(movements: Movement[], type: Movement['type']): number {
  return new Set(movements.filter(movement => movement.type === type).map(movement => movement.id)).size;
}

const describe = (count: number, type: Movement['type']) => `${count} ${nouns[type][count === 1 ? 0 : 1]}`;

/**
 * Escolha da nova categoria dos marcados (ADR 0035). Uma categoria serve a um tipo só: a escolhida
 * diz quais mudam, e o texto avisa o que fica como está.
 */
export default function BulkCategoryForm({ categories, selected, saving, onCancel, onConfirm }: BulkCategoryFormProps) {
  const [categoryId, setCategoryId] = useState('');
  const category = categories.find(item => item.id === categoryId);
  const visibleGroups = groups.filter(group => countOf(selected, group.type) > 0);
  const changing = category ? selected.filter(movement => movement.type === category.appliesTo) : [];
  const staying = category
    ? (['SAIDA', 'ENTRADA', 'TRANSFERENCIA'] as const)
      .filter(type => type !== category.appliesTo && countOf(selected, type) > 0)
      .map(type => describe(countOf(selected, type), type))
    : [];
  const changingCount = category ? countOf(selected, category.appliesTo) : 0;
  const stayingAlone = staying.length === 1 && staying[0].startsWith('1 ');

  return (
    <form
      aria-label="Trocar categoria"
      className="flex w-full flex-wrap items-center gap-2"
      onSubmit={event => {
        event.preventDefault();
        if (category) {
          onConfirm(category);
        }
      }}
    >
      <label className="min-w-0 flex-[1_1_200px] sm:max-w-xs">
        <span className="sr-only">Nova categoria</span>
        <select className="field h-9 text-[13px]" disabled={saving} onChange={event => setCategoryId(event.target.value)} value={categoryId}>
          <option disabled value="">Escolha a nova categoria</option>
          {visibleGroups.map(group => (
            <optgroup key={group.type} label={group.label}>
              {categories.filter(item => item.appliesTo === group.type).map(item => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="ml-auto flex gap-1">
        <button className="h-9 rounded-md px-2.5 text-xs text-finno-muted hover:text-finno-ink disabled:opacity-50" disabled={saving} onClick={onCancel} type="button">
          Cancelar
        </button>
        <button
          className="h-9 rounded-md bg-finno-green px-3 text-xs font-bold text-finno-green-ink hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={!category || saving}
          type="submit"
        >
          {saving ? 'Trocando...' : 'Trocar categoria'}
        </button>
      </div>
      {category && (
        <p aria-live="polite" className="w-full text-finno-muted">
          <strong className="font-semibold text-finno-ink">
            {describe(changingCount, category.appliesTo)} {changingCount === 1 ? 'vai' : 'vão'} para {category.label}.
          </strong>
          {staying.length > 0 && ` ${staying.join(' e ')} ${stayingAlone ? 'fica como está' : 'ficam como estão'}.`}
          {changing.some(movement => movement.installment) && (
            <span className="block text-finno-yellow">Compras parceladas mudam inteiras, com todas as parcelas.</span>
          )}
        </p>
      )}
    </form>
  );
}
