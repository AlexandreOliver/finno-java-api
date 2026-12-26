import { useState, type FormEvent } from 'react';
import type { Category } from '../../finance/model';
import type { Movement } from '../../movements/model/movement';

type BulkCategoryFormProps = {
  categories: Category[];
  /** Os marcados: só receitas ou só despesas. */
  selected: Movement[];
  /** Grava na API. Resolve com uma mensagem de erro, ou vazio quando deu certo. */
  onSubmit: (category: Category) => Promise<string>;
  onCancel: () => void;
};

/** Escolha da nova categoria dos marcados, dentro do painel lateral (ADR 0035). */
export default function BulkCategoryForm({ categories, selected, onSubmit, onCancel }: BulkCategoryFormProps) {
  const [categoryId, setCategoryId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const type = selected[0]?.type;
  const options = categories.filter(category => category.appliesTo === type);
  const category = options.find(item => item.id === categoryId);
  // Parcelas da mesma compra são um lançamento só.
  const count = new Set(selected.map(movement => movement.id)).size;
  const noun = type === 'ENTRADA' ? 'receita' : 'despesa';
  const current = [...new Set(selected.map(movement => movement.categoryLabel))].join(', ');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!category) {
      return;
    }
    setSubmitting(true);
    setError('');
    const message = await onSubmit(category);
    setSubmitting(false);
    setError(message);
  }

  return (
    <form aria-busy={submitting} aria-label="Trocar categoria" className="flex flex-1 flex-col gap-3" onSubmit={handleSubmit}>
      <div className="rounded-lg border border-finno-line bg-finno-field px-3 py-2.5">
        <p className="text-sm font-semibold">{count} {noun}{count === 1 ? '' : 's'}</p>
        <p className="mt-0.5 text-xs text-finno-muted">Hoje em: {current}</p>
      </div>
      <label className="block text-xs text-finno-muted">
        Nova categoria
        <select className="field mt-1" disabled={submitting} onChange={event => setCategoryId(event.target.value)} value={categoryId}>
          <option disabled value="">Escolha uma categoria</option>
          {options.map(item => (
            <option key={item.id} value={item.id}>{item.label}</option>
          ))}
        </select>
      </label>
      {selected.some(movement => movement.installment) && (
        <p className="text-xs text-finno-yellow">Compras parceladas mudam inteiras, com todas as parcelas.</p>
      )}
      {error && <p className="text-xs text-finno-red" role="alert">{error}</p>}
      <div className="mt-auto flex gap-2 pt-2">
        <button
          className="h-11 flex-1 rounded-lg border border-finno-line text-finno-ink hover:bg-finno-raised disabled:opacity-60"
          disabled={submitting}
          onClick={onCancel}
          type="button"
        >
          Cancelar
        </button>
        <button
          className="h-11 flex-[2] rounded-lg bg-finno-green font-bold text-finno-green-ink hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={!category || submitting}
          type="submit"
        >
          {submitting ? 'Trocando...' : 'Trocar categoria'}
        </button>
      </div>
    </form>
  );
}
