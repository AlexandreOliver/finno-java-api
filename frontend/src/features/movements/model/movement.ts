import type { AccountType } from '../../accounts/model/account';

/** Espelha o enum `MovementKind` do backend (ADR 0020). */
export type MovementType = 'ENTRADA' | 'SAIDA' | 'TRANSFERENCIA' | 'REEMBOLSO';

/**
 * Item de `GET /api/v1/movements` (ADR 0021). Receitas e despesas preenchem `account*` e
 * `category*`; transferências preenchem `sourceAccount*` e `targetAccount*`, e as recargas também a categoria (ADR 0043);
 * reembolsos (ADR 0042), só `account*`, a conta em que o dinheiro entrou. Os campos do outro
 * tipo vêm `null`.
 */
export interface Movement {
  id: string;
  type: MovementType;
  /** Obrigatória em receitas e despesas; opcional em transferências. */
  description: string | null;
  /** Valor positivo em centavos (ADR 0010). */
  amountCents: number;
  /** Data e hora local, como "2026-12-20T14:35" (ADR 0011). */
  occurredAt: string;
  timeZone: string;
  accountId: string | null;
  accountLabel: string | null;
  accountType: AccountType | null;
  categoryId: string | null;
  categoryLabel: string | null;
  sourceAccountId: string | null;
  sourceAccountLabel: string | null;
  sourceAccountType: AccountType | null;
  targetAccountId: string | null;
  targetAccountLabel: string | null;
  targetAccountType: AccountType | null;
  /** A outra pessoa, num empréstimo e nas devoluções e baixas dele (ADR 0041). */
  counterparty?: string | null;
  /** Parcela que o item representa; `null` (ou ausente) quando não é parcelada (ADR 0025). */
  installment?: MovementInstallment | null;
  /** Quanto deste item já foi reembolsado (ADR 0042); `amountCents` não o desconta. */
  refundedCents?: number;
  /** Quanto da compra inteira já foi reembolsado. */
  purchaseRefundedCents?: number;
  /** Quanto a compra inteira ainda aguarda de reembolso; zero sem a marca. */
  awaitingRefundCents?: number;
}

/** O valor que conta nos totais: numa despesa, sem o que foi reembolsado (ADR 0042). */
export function netAmountCents(movement: Movement): number {
  return movement.amountCents - (movement.refundedCents ?? 0);
}

/** Quanto ainda pode ser reembolsado da compra inteira; zero no que não é compra no cartão (ADR 0042). */
export function refundableCents(movement: Movement): number {
  return movement.type === 'SAIDA' && movement.accountType === 'CREDIT_CARD'
    ? (movement.installment?.totalAmountCents ?? movement.amountCents) - (movement.purchaseRefundedCents ?? 0)
    : 0;
}

/** Uma transferência para uma conta fora do patrimônio: só ela tem categoria, e conta como despesa (ADR 0043). */
export function isTopUp(movement: Movement): boolean {
  return movement.type === 'TRANSFERENCIA' && movement.categoryId !== null;
}

/** "Recarga" para uma conta fora do patrimônio; "Empréstimo" ou "Devolução" numa transferência com a conta de empréstimos; "Transferência" nas outras (ADR 0041). */
export function transferKind(movement: Movement): string {
  if (isTopUp(movement)) {
    return 'Recarga';
  }
  if (movement.targetAccountType === 'RECEIVABLE') {
    return 'Empréstimo';
  }
  return movement.sourceAccountType === 'RECEIVABLE' ? 'Devolução' : 'Transferência';
}

/** Identifica um item da lista: as parcelas de uma compra têm o mesmo id e se distinguem pelo número (ADR 0025). */
export function movementKey(movement: Movement): string {
  return `${movement.id}-${movement.installment?.number ?? 0}`;
}

/** Uma parcela de compra no cartão. Editar ou excluir o item vale para a compra inteira. */
export interface MovementInstallment {
  /** Número da parcela, a partir de 1. */
  number: number;
  count: number;
  /** Valor da compra inteira. */
  totalAmountCents: number;
  /** Data e hora local da compra, que é a da primeira parcela. */
  purchasedAt: string;
}

/** Filtros de `GET /api/v1/movements`; todos opcionais. */
export interface MovementQuery {
  /** Primeiro dia, inclusivo, como "2026-12-01". */
  from?: string;
  /** Último dia, inclusivo. */
  to?: string;
  type?: MovementType;
  /** Uma ou mais contas; numa transferência, vale a de origem ou a de destino. Vazio não filtra. */
  accountIds?: string[];
  /** Só compras que aguardam reembolso (ADR 0042). */
  awaitingRefund?: boolean;
  /** Nunca encontra transferências nem reembolsos. */
  categoryId?: string;
  /** Trecho da descrição; em transferências, também do nome das contas. */
  q?: string;
  page?: number;
  size?: number;
  /** Fuso de quem consulta: a lista não passa do fim do mês corrente nele. Ausente, o do navegador. */
  timeZone?: string;
}

/** Uma página da lista unificada; os totais valem para o filtro inteiro. */
export interface MovementPage {
  items: Movement[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  revenueCents: number;
  expenseCents: number;
  transfersCents: number;
  /** Reembolsos do filtro; `expenseCents` já vem sem o reembolsado (ADR 0042). */
  refundsCents?: number;
}
