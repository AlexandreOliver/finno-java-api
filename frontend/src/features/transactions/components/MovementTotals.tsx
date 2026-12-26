import { Tag, Trash2 } from 'lucide-react';
import { formatBRL } from '../../../shared/lib/format';
import type { Category } from '../../finance/model';
import type { Movement, MovementPage } from '../../movements/model/movement';
import BulkCategoryForm from './BulkCategoryForm';

export type Totals = Pick<MovementPage, 'revenueCents' | 'expenseCents' | 'transfersCents'>;

/** O que se faz com os marcados: confirmar a exclusão ou escolher a nova categoria. */
export type BulkAction = 'delete' | 'category';

type MovementTotalsProps = {
  /** Totais do filtro inteiro, vindos da API. */
  totals: Totals;
  /** Itens marcados na lista; com algum, os números passam a ser o subtotal deles. */
  selected: Movement[];
  categories: Category[];
  /** Ação em conjunto aberta, se houver. */
  action: BulkAction | null;
  /** A troca de categoria está sendo gravada. */
  changingCategory: boolean;
  /** Quantos lançamentos já foram processados na exclusão em curso; `null` fora dela. */
  deletedSoFar: number | null;
  onClear: () => void;
  onAction: (action: BulkAction | null) => void;
  onConfirmDelete: () => void;
  onConfirmCategory: (category: Category) => void;
};

/** Valor com sinal; zero fica sem sinal. */
function signedTotal(cents: number): string {
  return cents === 0 ? formatBRL(0) : formatBRL(cents, { signed: true });
}

/** Soma por tipo; uma parcela entra com o valor dela, não com o da compra. */
export function sumMovements(movements: Movement[]): Totals {
  const sum = (type: Movement['type']) => movements.reduce((total, item) => (item.type === type ? total + item.amountCents : total), 0);
  return { revenueCents: sum('ENTRADA'), expenseCents: sum('SAIDA'), transfersCents: sum('TRANSFERENCIA') };
}

/**
 * Faixa de totais acima da lista (ADR 0032). Sem seleção, mostra o filtro inteiro; com seleção, o
 * subtotal dos marcados e as ações em conjunto, e fica presa no alto ao rolar. A linha de cima
 * existe sempre, para a lista não se mexer quando a primeira caixa é marcada.
 */
export default function MovementTotals({
  totals, selected, categories, action, changingCategory, deletedSoFar, onClear, onAction, onConfirmDelete, onConfirmCategory,
}: MovementTotalsProps) {
  const hasSelection = selected.length > 0;
  const confirming = action === 'delete';
  // Transferências não têm categoria.
  const canChangeCategory = selected.some(item => item.type !== 'TRANSFERENCIA');
  const shown = hasSelection ? sumMovements(selected) : totals;
  // Parcelas da mesma compra são um lançamento só na exclusão.
  const deleteCount = new Set(selected.map(item => item.id)).size;
  const hasInstallments = selected.some(item => item.installment);
  const quietButton = 'h-8 rounded-md px-2.5 text-xs text-finno-muted hover:text-finno-ink disabled:opacity-50';
  const categoryButton = 'inline-flex h-8 items-center gap-1.5 rounded-md border border-finno-line px-2.5 text-xs font-semibold hover:bg-finno-raised';
  const redButton = 'inline-flex h-8 items-center gap-1.5 rounded-md bg-finno-red/15 px-2.5 text-xs font-semibold text-finno-red hover:bg-finno-red/25';

  return (
    <section
      aria-label={hasSelection ? 'Subtotal da seleção' : 'Totais do filtro'}
      className={`panel px-3 py-2.5 sm:px-4 sm:py-3 ${hasSelection ? 'sticky top-16 z-10 !border-finno-green/50 lg:top-2' : ''}`}
    >
      <div className="mb-1.5 flex min-h-8 flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <p aria-live="polite" className={hasSelection ? 'font-semibold' : 'text-finno-muted'}>
          {!hasSelection
            ? 'Total do filtro'
            : deletedSoFar !== null
              ? `Excluindo ${deletedSoFar} de ${deleteCount}...`
              : confirming
                ? `Excluir ${deleteCount} ${deleteCount === 1 ? 'lançamento' : 'lançamentos'}? Não dá para desfazer.`
                : `${selected.length} ${selected.length === 1 ? 'selecionada' : 'selecionadas'}`}
          {confirming && deletedSoFar === null && hasInstallments && (
            <span className="block font-normal text-finno-yellow">Compras parceladas são excluídas inteiras, com todas as parcelas.</span>
          )}
        </p>
        {hasSelection && deletedSoFar === null && action !== 'category' && (
          <div className="ml-auto flex gap-1">
            {confirming ? (
              <>
                <button className={quietButton} onClick={() => onAction(null)} type="button">Cancelar</button>
                <button className={redButton} onClick={onConfirmDelete} type="button">Confirmar exclusão</button>
              </>
            ) : (
              <>
                <button aria-label="Limpar seleção" className={quietButton} onClick={onClear} type="button">
                  Limpar<span className="hidden sm:inline">&nbsp;seleção</span>
                </button>
                {canChangeCategory && (
                  <button aria-label="Trocar categoria das selecionadas" className={categoryButton} onClick={() => onAction('category')} type="button">
                    <Tag aria-hidden="true" size={14} />
                    <span><span className="hidden sm:inline">Trocar c</span><span className="sm:hidden">C</span>ategoria</span>
                  </button>
                )}
                <button aria-label="Excluir selecionadas" className={redButton} onClick={() => onAction('delete')} type="button">
                  <Trash2 aria-hidden="true" size={14} />
                  <span>Excluir<span className="hidden sm:inline"> selecionadas</span></span>
                </button>
              </>
            )}
          </div>
        )}
        {hasSelection && action === 'category' && (
          <BulkCategoryForm
            categories={categories}
            onCancel={() => onAction(null)}
            onConfirm={onConfirmCategory}
            saving={changingCategory}
            selected={selected}
          />
        )}
      </div>
      {/* No celular, uma linha por total (nome à esquerda, valor à direita); a partir de sm, três colunas. */}
      <dl className="grid gap-1 sm:grid-cols-3 sm:gap-2">
        {[
          { label: 'Entradas', value: signedTotal(shown.revenueCents), tone: 'text-finno-green' },
          { label: 'Saídas', value: signedTotal(-shown.expenseCents), tone: 'text-finno-red' },
          { label: 'Transferências', value: formatBRL(shown.transfersCents), tone: 'text-finno-ink' },
        ].map(item => (
          <div className="flex items-baseline justify-between gap-3 sm:block" key={item.label}>
            <dt className="text-xs text-finno-muted">{item.label}</dt>
            <dd className={`num whitespace-nowrap text-sm font-semibold sm:text-lg ${item.tone}`}>{item.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
