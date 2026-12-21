import { useState } from 'react';
import { ArrowRight, Trash2 } from 'lucide-react';
import { formatLocalDateTime } from '../../../shared/lib/dateTime';
import { formatBRL } from '../../../shared/lib/format';
import type { Transfer } from '../model/transfer';

interface TransferListProps {
  transfers: Transfer[];
  isLoading: boolean;
  deletingId: string | null;
  onDelete: (transfer: Transfer) => void;
}

export function transferName(transfer: Transfer): string {
  return `${transfer.sourceAccountLabel} para ${transfer.targetAccountLabel}`;
}

/** A exclusão pede confirmação na própria linha e reverte os dois saldos (ADR 0007). */
export default function TransferList({ transfers, isLoading, deletingId, onDelete }: TransferListProps) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  if (isLoading) {
    return <p className="text-sm text-finno-muted" role="status">Carregando transferências...</p>;
  }
  if (transfers.length === 0) {
    return (
      <p className="rounded-[10px] border border-dashed border-finno-line p-6 text-sm text-finno-muted">
        Nenhuma transferência registrada.
      </p>
    );
  }

  return (
    <ul aria-label="Transferências" className="divide-y divide-finno-line-soft rounded-[10px] border border-finno-line bg-finno-panel">
      {transfers.map(transfer => (
        <li className="flex items-center gap-4 px-4 py-3" key={transfer.id}>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-finno-ink">
              <span>{transfer.sourceAccountLabel}</span>
              <ArrowRight aria-label="para" size={14} />
              <span>{transfer.targetAccountLabel}</span>
            </p>
            <p className="mt-0.5 truncate text-xs text-finno-muted">
              {formatLocalDateTime(transfer.executedAt)}
              {transfer.description ? ` · ${transfer.description}` : ''}
            </p>
          </div>
          <p className="num text-sm text-finno-ink">{formatBRL(transfer.amountCents)}</p>
          {confirmingId === transfer.id ? (
            <span className="inline-flex items-center gap-1">
              <button
                aria-label={`Confirmar exclusão da transferência ${transferName(transfer)}`}
                className="h-9 rounded-md bg-finno-red/15 px-2.5 text-xs font-semibold text-finno-red hover:bg-finno-red/25"
                onClick={() => {
                  setConfirmingId(null);
                  onDelete(transfer);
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
            <button
              aria-label={`Excluir transferência ${transferName(transfer)}`}
              className="rounded-md p-2 text-finno-muted hover:bg-finno-raised hover:text-finno-red disabled:opacity-50"
              disabled={deletingId === transfer.id}
              onClick={() => setConfirmingId(transfer.id)}
              type="button"
            >
              <Trash2 aria-hidden="true" size={16} />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
