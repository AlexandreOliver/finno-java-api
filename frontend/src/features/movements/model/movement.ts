import type { AccountType } from '../../accounts/model/account';

/** Espelha o enum `MovementKind` do backend (ADR 0020). */
export type MovementType = 'ENTRADA' | 'SAIDA' | 'TRANSFERENCIA';

/**
 * Item de `GET /api/v1/movements` (ADR 0021). Receitas e despesas preenchem `account*` e
 * `category*`; transferências preenchem `sourceAccount*` e `targetAccount*`. Os campos do outro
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
}

/** "Empréstimo" ou "Devolução" numa transferência com a conta de empréstimos; "Transferência" nas outras (ADR 0041). */
export function transferKind(movement: Movement): string {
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
  /** Nunca encontra transferências. */
  categoryId?: string;
  /** Trecho da descrição; em transferências, também do nome das contas. */
  q?: string;
  page?: number;
  size?: number;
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
}
