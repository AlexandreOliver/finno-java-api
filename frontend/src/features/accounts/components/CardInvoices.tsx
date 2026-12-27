import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { ErrorNote, LoadingNote } from '../../../shared/components/Status';
import { formatBRL, formatMonthLabel, formatShortMonth } from '../../../shared/lib/format';
import { useAsync } from '../../../shared/lib/useAsync';
import { fetchCardInvoices } from '../api/accountsApi';
import type { Account, CardInvoice, InvoiceStatus } from '../model/account';

type CardInvoicesProps = {
  card: Account;
  timeZone: string;
  /** Muda depois de cada gravação, para recarregar as faturas (ADR 0016). */
  version: number;
  /** Abre a transferência que paga o que falta da fatura. */
  onPay?: (invoice: CardInvoice) => void;
};

const statusLabel: Record<InvoiceStatus, string> = {
  OPEN: 'Aberta',
  FUTURE: 'Futura',
  CLOSED: 'Fechada',
  OVERDUE: 'Vencida',
  PAID: 'Paga',
};

const statusTone: Record<InvoiceStatus, string> = {
  OPEN: 'border-finno-green/40 text-finno-green',
  FUTURE: 'border-finno-line text-finno-muted',
  CLOSED: 'border-finno-yellow/40 text-finno-yellow',
  OVERDUE: 'border-finno-red/40 text-finno-red',
  PAID: 'border-finno-line text-finno-muted',
};

/** "2027-01-13" → "13/01". */
function dayMonth(isoDate: string): string {
  const [, month, day] = isoDate.split('-');
  return `${day}/${month}`;
}

const remaining = (invoice: CardInvoice) => Math.max(invoice.totalCents - invoice.paidCents, 0);

/**
 * A fatura a pagar agora: a fechada mais antiga que falta pagar ou, sem nenhuma, a aberta.
 */
function invoiceToPay(invoices: CardInvoice[]): CardInvoice | undefined {
  return invoices.find(invoice => (invoice.status === 'OVERDUE' || invoice.status === 'CLOSED') && remaining(invoice) > 0)
    ?? invoices.find(invoice => invoice.status === 'OPEN');
}

/**
 * Faturas de um cartão (ADR 0025): a fatura a pagar em destaque e a lista das outras, cada uma
 * com as suas compras e parcelas. Pagar é transferir de outra conta para o cartão; os pagamentos
 * quitam as faturas mais antigas primeiro.
 */
export default function CardInvoices({ card, timeZone, version, onPay }: CardInvoicesProps) {
  const invoices = useAsync(
    () => fetchCardInvoices(card.id, timeZone),
    [card.id, timeZone, version],
    'Não foi possível carregar as faturas do cartão.',
  );
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showFuture, setShowFuture] = useState(false);
  const list = invoices.data?.accountId === card.id ? invoices.data.invoices : null;
  const current = list ? invoiceToPay(list) : undefined;
  // A aberta no topo e as passadas abaixo, da mais nova para a mais antiga; as futuras, que só
  // têm parcelas, ficam recolhidas em ordem de vencimento.
  const recent = list ? list.filter(invoice => invoice.status !== 'FUTURE').reverse() : [];
  const future = list ? list.filter(invoice => invoice.status === 'FUTURE') : [];

  // A última fatura com parcela (a aberta já pode ter a do mês que vem): depois dela, o cartão não tem mais nada parcelado (ADR 0040).
  const lastInstallment = (list ?? [])
    .filter(invoice => (invoice.status === 'OPEN' || invoice.status === 'FUTURE') && invoice.items.some(item => item.installmentCount > 1))
    .at(-1)?.month;

  const row = (invoice: CardInvoice) => {
    const open = expanded === invoice.month;
    return (
      <li key={invoice.month}>
        <button
          aria-expanded={open}
          className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-left hover:bg-finno-raised"
          onClick={() => setExpanded(open ? null : invoice.month)}
          type="button"
        >
          <span className="min-w-[8.5rem] font-medium">{formatMonthLabel(invoice.month)}</span>
          <span className="num text-xs text-finno-muted">vence {dayMonth(invoice.dueOn)}</span>
          <span className={`rounded-full border px-2 py-0.5 text-[11px] ${statusTone[invoice.status]}`}>
            {statusLabel[invoice.status]}
          </span>
          <span className="num ml-auto font-semibold">{formatBRL(invoice.totalCents)}</span>
          <ChevronDown aria-hidden="true" className={`text-finno-muted transition-transform ${open ? 'rotate-180' : ''}`} size={16} />
        </button>
        {open && (
          invoice.items.length === 0 ? (
            <p className="px-3 pb-3 text-xs text-finno-muted">Nenhuma compra nesta fatura ainda.</p>
          ) : (
            <ul aria-label={`Compras da fatura de ${formatMonthLabel(invoice.month).toLowerCase()}`} className="flex flex-col gap-1 px-3 pb-3">
              {invoice.items.map(item => (
                <li className="flex items-baseline gap-3 text-[13px]" key={`${item.movementId ?? 'opening'}-${item.installmentNumber}`}>
                  <span className="num w-11 shrink-0 text-xs text-finno-muted">{dayMonth(item.occurredAt.slice(0, 10))}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {item.description}
                    {item.installmentCount > 1 && (
                      <span className="num ml-1.5 text-xs text-finno-muted">
                        {item.installmentNumber}/{item.installmentCount}
                      </span>
                    )}
                  </span>
                  <span className={`num ${item.amountCents < 0 ? 'text-finno-green' : ''}`}>{formatBRL(item.amountCents)}</span>
                </li>
              ))}
            </ul>
          )
        )}
      </li>
    );
  };

  return (
    <section aria-labelledby="card-invoices-title" className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <h3 className="text-[13px] font-semibold" id="card-invoices-title">Faturas</h3>
        <span className="text-xs text-finno-muted">
          fecha dia {card.closingDay} · vence dia {card.dueDay}
        </span>
        {card.upcomingCents !== 0 && (
          <span className="ml-auto text-xs text-finno-muted">
            Parcelas dos próximos meses: <span className="num text-finno-ink">{formatBRL(-card.upcomingCents)}</span>
            {lastInstallment && ` · terminam na fatura de ${formatShortMonth(lastInstallment)}/${lastInstallment.slice(0, 4)}`}
          </span>
        )}
      </div>

      {invoices.error && <ErrorNote message={invoices.error} onRetry={invoices.reload} />}
      {!list && invoices.loading && <LoadingNote>Carregando as faturas...</LoadingNote>}

      {current && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-finno-line p-3">
          <div className="flex min-w-0 flex-col">
            <span className="text-xs text-finno-muted">
              Fatura de {formatMonthLabel(current.month).toLowerCase()} · vence {dayMonth(current.dueOn)}
            </span>
            <span className="num text-xl font-semibold">{formatBRL(remaining(current))}</span>
            {current.paidCents > 0 && (
              <span className="num text-[11px] text-finno-muted">
                {formatBRL(current.paidCents)} já pagos de {formatBRL(current.totalCents)}
              </span>
            )}
          </div>
          <span className={`rounded-full border px-2 py-0.5 text-[11px] ${statusTone[current.status]}`}>
            {statusLabel[current.status]}
          </span>
          {onPay && remaining(current) > 0 && (
            <button
              className="ml-auto inline-flex h-10 items-center rounded-lg bg-finno-green px-3.5 font-bold text-finno-green-ink hover:brightness-110"
              onClick={() => onPay(current)}
              type="button"
            >
              Pagar fatura
            </button>
          )}
        </div>
      )}

      {list && (
        <ul aria-label="Faturas do cartão" className="flex flex-col divide-y divide-finno-line-soft rounded-lg border border-finno-line">
          {future.length > 0 && (
            <li>
              <button
                aria-expanded={showFuture}
                className="flex w-full items-center gap-3 px-3 py-2 text-left text-[13px] text-finno-muted hover:bg-finno-raised hover:text-finno-ink"
                onClick={() => setShowFuture(value => !value)}
                type="button"
              >
                {showFuture ? 'Esconder' : 'Ver'} {future.length === 1 ? 'a próxima fatura' : `as próximas ${future.length} faturas`}
                <ChevronDown aria-hidden="true" className={`ml-auto transition-transform ${showFuture ? 'rotate-180' : ''}`} size={16} />
              </button>
            </li>
          )}
          {showFuture && [...future].reverse().map(row)}
          {recent.map(row)}
        </ul>
      )}
    </section>
  );
}
