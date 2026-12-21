import { ArrowRight, Trash2 } from 'lucide-react';
import { formatBRL } from '../../../shared/lib/format';
import type { Transfer } from '../model/transfer';

interface TransferListProps {
  transfers: Transfer[];
  isLoading: boolean;
  deletingId: string | null;
  onDelete: (transfer: Transfer) => void;
}

/** A API grava `executedAt` no início do dia em America/Sao_Paulo (ADR 0007). */
const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
});

export function transferName(transfer: Transfer): string {
  return `${transfer.sourceAccountLabel} para ${transfer.targetAccountLabel}`;
}

export default function TransferList({ transfers, isLoading, deletingId, onDelete }: TransferListProps) {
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
              {dateFormatter.format(new Date(transfer.executedAt))}
              {transfer.description ? ` · ${transfer.description}` : ''}
            </p>
          </div>
          <p className="num text-sm text-finno-ink">{formatBRL(Math.round(transfer.amount * 100))}</p>
          <button
            aria-label={`Excluir transferência ${transferName(transfer)}`}
            className="rounded-md p-2 text-finno-muted hover:bg-finno-raised hover:text-finno-red disabled:opacity-50"
            disabled={deletingId === transfer.id}
            onClick={() => onDelete(transfer)}
            type="button"
          >
            <Trash2 aria-hidden="true" size={16} />
          </button>
        </li>
      ))}
    </ul>
  );
}
