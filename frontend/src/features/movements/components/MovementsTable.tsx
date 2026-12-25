import { useState } from 'react';
import { ArrowLeftRight, Pencil, Trash2 } from 'lucide-react';
import { formatLocalDateTime } from '../../../shared/lib/dateTime';
import { formatBRL, formatDayMonth } from '../../../shared/lib/format';
import type { Category } from '../../finance/model';
import type { Movement } from '../model/movement';

type MovementsTableProps = {
  movements: Movement[];
  /** Usadas só para a cor do marcador; o nome vem do próprio item. */
  categories: Category[];
  caption: string;
  emptyMessage: string;
  /**
   * Com `onEdit` e `onDelete`, a tabela ganha a coluna de ações. Só receitas e despesas são
   * editadas; transferências são excluídas e lançadas de novo.
   */
  onEdit?: (movement: Movement) => void;
  onDelete?: (movement: Movement) => void;
  editingId?: string | null;
  busyId?: string | null;
};

/** "Conta principal → Carteira". */
export function transferRoute(movement: Movement): string {
  return `${movement.sourceAccountLabel} → ${movement.targetAccountLabel}`;
}

/** Nome do item para os botões e avisos. */
export function movementName(movement: Movement): string {
  return movement.type === 'TRANSFERENCIA' ? `transferência ${transferRoute(movement)}` : movement.description ?? '';
}

/**
 * Receitas, despesas e transferências na mesma lista (ADR 0022). Transferências levam a marca
 * "⇄ Transferência", o caminho entre as contas e o valor sem sinal, porque não mudam o total.
 */
export default function MovementsTable({ movements, categories, caption, emptyMessage, onEdit, onDelete, editingId, busyId }: MovementsTableProps) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const actions = onEdit && onDelete ? { onEdit, onDelete } : null;
  const categoryById = new Map(categories.map(category => [category.id, category]));
  const baseCell = 'border-t border-finno-line-soft px-2 py-2 sm:px-2.5';
  const cell = `${baseCell} whitespace-nowrap`;
  const iconButton = 'grid size-9 place-items-center rounded-md text-finno-muted hover:bg-finno-raised hover:text-finno-ink disabled:opacity-50';

  return (
    <div className="relative overflow-x-auto">
      <table className="w-full border-collapse text-left text-[13px]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-xs text-finno-muted">
            <th className="px-2.5 pb-2 font-medium" scope="col">Data</th>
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
              <td className={`${cell} py-8 text-center text-finno-muted`} colSpan={actions ? 6 : 5}>{emptyMessage}</td>
            </tr>
          )}
          {movements.map((movement, index) => {
            const isTransfer = movement.type === 'TRANSFERENCIA';
            const name = movementName(movement);
            const rowTone = movement.id === editingId
              ? 'bg-finno-green/10'
              : isTransfer ? 'bg-[#101714]' : index % 2 === 0 ? 'bg-white/[0.015]' : '';
            const category = movement.categoryId ? categoryById.get(movement.categoryId) : undefined;
            const signed = movement.type === 'ENTRADA' ? movement.amountCents : -movement.amountCents;
            return (
              // Cada parcela é um item com o id da compra; o número a distingue (ADR 0025).
              <tr className={rowTone} key={`${movement.id}-${movement.installment?.number ?? 0}`}>
                <td className={`${cell} num text-finno-muted`} title={formatLocalDateTime(movement.occurredAt)}>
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
                  {isTransfer && movement.description && (
                    <span className="block text-xs font-normal text-finno-muted">{movement.description}</span>
                  )}
                  {/* Em telas estreitas, categoria e conta descem para baixo da descrição. */}
                  <span className="block text-xs font-normal text-finno-muted sm:hidden">
                    {isTransfer ? '⇄ Transferência' : `${movement.categoryLabel} · ${movement.accountLabel}`}
                  </span>
                </td>
                <td className={`${cell} hidden sm:table-cell`}>
                  {isTransfer ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-finno-line px-2 py-0.5 text-[11px] text-finno-muted">
                      <ArrowLeftRight aria-hidden="true" size={11} />
                      Transferência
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
                    {confirmingId === movement.id ? (
                      <span className="inline-flex items-center gap-1">
                        <button
                          aria-label={`Confirmar exclusão de ${name}`}
                          className="h-9 rounded-md bg-finno-red/15 px-2.5 text-xs font-semibold text-finno-red hover:bg-finno-red/25"
                          onClick={() => {
                            setConfirmingId(null);
                            actions.onDelete(movement);
                          }}
                          type="button"
                        >
                          Excluir
                        </button>
                        <button className="h-9 rounded-md px-2 text-xs text-finno-muted hover:text-finno-ink" onClick={() => setConfirmingId(null)} type="button">
                          Cancelar
                        </button>
                      </span>
                    ) : (
                      <span className="inline-flex gap-0.5">
                        {isTransfer ? (
                          <span aria-hidden="true" className="size-9" />
                        ) : (
                          <button aria-label={`Editar ${name}`} className={iconButton} onClick={() => actions.onEdit(movement)} type="button">
                            <Pencil aria-hidden="true" size={15} />
                          </button>
                        )}
                        <button
                          aria-label={`Excluir ${name}`}
                          className={iconButton}
                          disabled={busyId === movement.id}
                          onClick={() => setConfirmingId(movement.id)}
                          type="button"
                        >
                          <Trash2 aria-hidden="true" size={15} />
                        </button>
                      </span>
                    )}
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
