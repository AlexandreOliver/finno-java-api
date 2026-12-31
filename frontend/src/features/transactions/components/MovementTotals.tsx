import { ArrowLeftRight, Tag, Trash2 } from 'lucide-react';
import { formatBRL } from '../../../shared/lib/format';
import { isTopUp, netAmountCents, type Movement, type MovementPage } from '../../movements/model/movement';

export type Totals = Pick<MovementPage, 'revenueCents' | 'expenseCents' | 'transfersCents' | 'refundsCents'>;

type MovementTotalsProps = {
  /** Totais do filtro inteiro, vindos da API. */
  totals: Totals;
  /** Itens marcados na lista; com algum, os números passam a ser o subtotal deles. */
  selected: Movement[];
  /** Contas fora do patrimônio: o que se lança nelas não entra no subtotal (ADR 0043). */
  outsideAccountIds?: ReadonlySet<string>;
  confirming: boolean;
  /** Quantos lançamentos já foram processados na exclusão em curso; `null` fora dela. */
  deletedSoFar: number | null;
  onClear: () => void;
  /** Abre a troca de categoria dos marcados (ADR 0035). */
  onChangeCategory: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
};

/** Valor com sinal; zero fica sem sinal. */
function signedTotal(cents: number): string {
  return cents === 0 ? formatBRL(0) : formatBRL(cents, { signed: true });
}

/** Soma por tipo, sem o reembolsado das despesas (ADR 0042); uma parcela entra com o valor dela, não com o da compra. A recarga soma nas despesas, e os
 * lançamentos das contas fora do patrimônio não somam, como na API (ADR 0043). */
export function sumMovements(movements: Movement[], outsideAccountIds: ReadonlySet<string> = new Set()): Totals {
  const counted = movements.filter(item => item.accountId === null || !outsideAccountIds.has(item.accountId) || item.type === 'REEMBOLSO');
  const sum = (type: Movement['type']) => counted.reduce(
    (total, item) => ((isTopUp(item) ? 'SAIDA' : item.type) === type ? total + netAmountCents(item) : total), 0);
  return { revenueCents: sum('ENTRADA'), expenseCents: sum('SAIDA'), transfersCents: sum('TRANSFERENCIA'), refundsCents: sum('REEMBOLSO') };
}

/**
 * Faixa de totais acima da lista (ADR 0032). Sem seleção, mostra o filtro inteiro; com seleção, o
 * subtotal dos marcados e as ações em conjunto, e fica presa no alto ao rolar. A linha de cima
 * existe sempre, para a lista não se mexer quando a primeira caixa é marcada.
 */
export default function MovementTotals({
  totals, selected, outsideAccountIds, confirming, deletedSoFar, onClear, onChangeCategory, onAskDelete, onCancelDelete, onConfirmDelete,
}: MovementTotalsProps) {
  const hasSelection = selected.length > 0;
  const shown = hasSelection ? sumMovements(selected, outsideAccountIds) : totals;
  // Parcelas da mesma compra são um lançamento só na exclusão.
  const deleteCount = new Set(selected.map(item => item.id)).size;
  const hasInstallments = selected.some(item => item.installment);
  // Uma categoria serve a um tipo só, e transferências e reembolsos não têm: seleção misturada não oferece a troca.
  const canChangeCategory = hasSelection && (selected[0].type === 'ENTRADA' || selected[0].type === 'SAIDA') && selected.every(item => item.type === selected[0].type);
  // Reembolsos só ganham lugar quando há algum: já estão descontados das saídas.
  const refunds = shown.refundsCents ?? 0;
  const quietButton = 'h-8 rounded-md px-2.5 text-xs text-finno-muted hover:text-finno-ink disabled:opacity-50';
  const neutralButton = 'inline-flex h-8 items-center gap-1.5 rounded-md bg-finno-raised px-2.5 text-xs font-semibold text-finno-ink hover:brightness-125';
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
        {hasSelection && deletedSoFar === null && (
          <div className="ml-auto flex gap-1">
            {confirming ? (
              <>
                <button className={quietButton} onClick={onCancelDelete} type="button">Cancelar</button>
                <button className={redButton} onClick={onConfirmDelete} type="button">Confirmar exclusão</button>
              </>
            ) : (
              <>
                <button aria-label="Limpar seleção" className={quietButton} onClick={onClear} type="button">
                  Limpar<span className="hidden sm:inline">&nbsp;seleção</span>
                </button>
                {canChangeCategory && (
                  <button aria-label="Trocar categoria das selecionadas" className={neutralButton} onClick={onChangeCategory} type="button">
                    <ArrowLeftRight aria-hidden="true" className="sm:hidden" size={14} />
                    <Tag aria-hidden="true" className="hidden sm:block" size={14} />
                    <span><span className="hidden sm:inline">Trocar c</span><span className="sm:hidden">C</span>ategoria</span>
                  </button>
                )}
                <button aria-label="Excluir selecionadas" className={redButton} onClick={onAskDelete} type="button">
                  <Trash2 aria-hidden="true" size={14} />
                  <span>Excluir<span className="hidden sm:inline"> selecionadas</span></span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
      {/* No celular, uma linha por total (nome à esquerda, valor à direita); a partir de sm, em colunas. */}
      <dl className={`grid gap-1 sm:gap-2 ${refunds > 0 ? 'sm:grid-cols-4' : 'sm:grid-cols-3'}`}>
        {[
          { label: 'Entradas', value: signedTotal(shown.revenueCents), tone: 'text-finno-green' },
          { label: 'Saídas', value: signedTotal(-shown.expenseCents), tone: 'text-finno-red' },
          { label: 'Transferências', value: formatBRL(shown.transfersCents), tone: 'text-finno-ink' },
          ...(refunds > 0 ? [{ label: 'Reembolsos', value: formatBRL(refunds), tone: 'text-finno-ink' }] : []),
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
