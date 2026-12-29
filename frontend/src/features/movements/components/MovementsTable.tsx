import { ArrowLeftRight } from 'lucide-react';
import { formatLocalDateTime } from '../../../shared/lib/dateTime';
import { formatBRL, formatDayMonth } from '../../../shared/lib/format';
import type { Category } from '../../finance/model';
import { movementKey, transferKind, type Movement } from '../model/movement';
import MovementMenu from './MovementMenu';

export type MovementSelection = {
  /** Chaves de `movementKey`. */
  keys: ReadonlySet<string>;
  /** Marca ou desmarca os itens. */
  onChange: (movements: Movement[], selected: boolean) => void;
  /** Trava as caixas, como enquanto a lista recarrega. */
  disabled?: boolean;
};

type MovementsTableProps = {
  movements: Movement[];
  /** Usadas só para a cor do marcador; o nome vem do próprio item. */
  categories: Category[];
  caption: string;
  emptyMessage: string;
  /**
   * Com `onEdit` e `onDelete`, a tabela ganha o menu "⋮" em cada linha. Só receitas e despesas são
   * editadas; transferências e baixas de empréstimos são excluídas e lançadas de novo.
   */
  onEdit?: (movement: Movement) => void;
  onDelete?: (movement: Movement) => void;
  /** Com `selection`, cada linha ganha uma caixa de seleção e o cabeçalho, a da página inteira (ADR 0032). */
  selection?: MovementSelection;
  editingId?: string | null;
  busyId?: string | null;
  /** Trava editar e excluir em todas as linhas, como durante a exclusão em lote. */
  actionsDisabled?: boolean;
};

/** "Conta principal → Carteira". */
export function transferRoute(movement: Movement): string {
  return `${movement.sourceAccountLabel} → ${movement.targetAccountLabel}`;
}

/** Nome do item para os botões e avisos. */
export function movementName(movement: Movement): string {
  return movement.type === 'TRANSFERENCIA' ? `${transferKind(movement).toLowerCase()} ${movement.counterparty ?? transferRoute(movement)}` : movement.description ?? '';
}

/**
 * Receitas, despesas e transferências na mesma lista (ADR 0022). Transferências levam a marca
 * "⇄ Transferência", o caminho entre as contas e o valor sem sinal, porque não mudam o total.
 */
export default function MovementsTable({ movements, categories, caption, emptyMessage, onEdit, onDelete, selection, editingId, busyId, actionsDisabled }: MovementsTableProps) {
  const actions = onEdit && onDelete ? { onEdit, onDelete } : null;
  const columns = 5 + (actions ? 1 : 0) + (selection ? 1 : 0);
  const selectedOnPage = selection ? movements.filter(movement => selection.keys.has(movementKey(movement))).length : 0;
  const allSelected = movements.length > 0 && selectedOnPage === movements.length;
  const categoryById = new Map(categories.map(category => [category.id, category]));
  const baseCell = 'border-t border-finno-line-soft px-2 py-2 sm:px-2.5';
  const cell = `${baseCell} whitespace-nowrap`;
  /** No celular, a caixa de seleção ocupa o lugar da data, que desce para baixo da descrição. */
  const dateCell = selection ? 'hidden sm:table-cell' : '';
  /** Área de toque maior que a caixa. */
  const checkboxArea = 'grid size-9 cursor-pointer place-items-center';

  return (
    <div className="relative overflow-x-auto">
      <table className="w-full border-collapse text-left text-[13px]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-xs text-finno-muted">
            {selection && (
              <th className="w-px pb-1 pr-1" scope="col">
                <label className={checkboxArea}>
                  <input
                    aria-label="Selecionar todas desta página"
                    checked={allSelected}
                    className="size-4 accent-finno-green"
                    disabled={selection.disabled || movements.length === 0}
                    onChange={() => selection.onChange(movements, !allSelected)}
                    ref={input => {
                      if (input) {
                        input.indeterminate = selectedOnPage > 0 && !allSelected;
                      }
                    }}
                    type="checkbox"
                  />
                </label>
              </th>
            )}
            <th className={`px-2.5 pb-2 font-medium ${dateCell}`} scope="col">Data</th>
            <th className="px-2.5 pb-2 font-medium" scope="col">Descrição</th>
            <th className="hidden px-2.5 pb-2 font-medium sm:table-cell" scope="col">Categoria</th>
            <th className="hidden px-2.5 pb-2 font-medium md:table-cell" scope="col">Conta</th>
            <th className="px-2.5 pb-2 text-right font-medium" scope="col">Valor</th>
            {actions && (
              <th className="w-px px-2.5 pb-2 text-right font-medium" scope="col"><span className="sr-only">Ações</span></th>
            )}
          </tr>
        </thead>
        <tbody>
          {movements.length === 0 && (
            <tr>
              <td className={`${cell} py-8 text-center text-finno-muted`} colSpan={columns}>{emptyMessage}</td>
            </tr>
          )}
          {movements.map((movement, index) => {
            const isTransfer = movement.type === 'TRANSFERENCIA';
            const name = movementName(movement);
            const key = movementKey(movement);
            const selected = selection?.keys.has(key) ?? false;
            const rowTone = selected || movement.id === editingId
              ? 'bg-finno-green/10'
              : isTransfer ? 'bg-[#101714]' : index % 2 === 0 ? 'bg-white/[0.015]' : '';
            const category = movement.categoryId ? categoryById.get(movement.categoryId) : undefined;
            const signed = movement.type === 'ENTRADA' ? movement.amountCents : -movement.amountCents;
            return (
              // Cada parcela é um item com o id da compra; o número a distingue (ADR 0025).
              <tr className={rowTone} key={key}>
                {selection && (
                  <td className={`${baseCell} w-px !p-0`}>
                    <label className={checkboxArea}>
                      <input
                        aria-label={`Selecionar ${name}${movement.installment ? `, parcela ${movement.installment.number} de ${movement.installment.count}` : ''}`}
                        checked={selected}
                        className="size-4 accent-finno-green"
                        disabled={selection.disabled}
                        onChange={() => selection.onChange([movement], !selected)}
                        type="checkbox"
                      />
                    </label>
                  </td>
                )}
                <td className={`${cell} num text-finno-muted ${dateCell}`} title={formatLocalDateTime(movement.occurredAt)}>
                  {formatDayMonth(movement.occurredAt.slice(0, 10))}
                </td>
                <td className={`${baseCell} font-medium`}>
                  <span>{isTransfer ? transferRoute(movement) : movement.description}</span>
                  {movement.installment && (
                    <span
                      className="num ml-2 rounded-full border border-finno-line px-1.5 py-0.5 text-[11px] font-normal text-finno-muted"
                      title={`Parcela ${movement.installment.number} de ${movement.installment.count} de uma compra de ${formatBRL(movement.installment.totalAmountCents)}`}
                    >
                      {movement.installment.number}/{movement.installment.count}
                    </span>
                  )}
                  {isTransfer && (movement.counterparty || movement.description) && (
                    <span className="block text-xs font-normal text-finno-muted">{[movement.counterparty, movement.description].filter(Boolean).join(' · ')}</span>
                  )}
                  {/* Em telas estreitas, categoria e conta descem para baixo da descrição. */}
                  <span className="block text-xs font-normal text-finno-muted sm:hidden">
                    {selection && `${formatDayMonth(movement.occurredAt.slice(0, 10))} · `}
                    {isTransfer ? `⇄ ${transferKind(movement)}` : `${movement.categoryLabel} · ${movement.accountLabel}`}
                  </span>
                </td>
                <td className={`${cell} hidden sm:table-cell`}>
                  {isTransfer ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-finno-line px-2 py-0.5 text-[11px] text-finno-muted">
                      <ArrowLeftRight aria-hidden="true" size={11} />
                      {transferKind(movement)}
                    </span>
                  ) : (
                    <>
                      <span aria-hidden="true" className="mr-2 inline-block size-2 rounded-full" style={{ backgroundColor: category?.color }} />
                      {movement.categoryLabel}
                    </>
                  )}
                </td>
                <td className={`${cell} hidden text-finno-muted md:table-cell`}>{isTransfer ? '—' : movement.accountLabel}</td>
                <td className={`${cell} num text-right font-medium ${
                  isTransfer ? 'text-finno-muted' : movement.type === 'ENTRADA' ? 'text-finno-green' : 'text-finno-ink'
                }`}>
                  {isTransfer ? formatBRL(movement.amountCents) : formatBRL(signed, { signed: true })}
                </td>
                {actions && (
                  <td className={`${cell} w-px py-1 text-right`}>
                    <MovementMenu
                      disabled={actionsDisabled || busyId === movement.id}
                      installment={Boolean(movement.installment)}
                      name={name}
                      onDelete={() => actions.onDelete(movement)}
                      onEdit={isTransfer || movement.accountType === 'RECEIVABLE' ? undefined : () => actions.onEdit(movement)}
                    />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
