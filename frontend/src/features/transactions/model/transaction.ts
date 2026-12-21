import type { AccountType } from '../../accounts/model/account';

/** Espelha o enum `TransactionType` do backend (ADR 0003). */
export type TransactionType = 'ENTRADA' | 'SAIDA';

export interface Transaction {
  id: string;
  description: string;
  type: TransactionType;
  /** Valor positivo em centavos (ADR 0010). */
  amountCents: number;
  /** Data e hora local, como "2026-12-20T14:35" (ADR 0011). */
  paidAt: string;
  /** Fuso IANA de quem registrou, como "America/Sao_Paulo". */
  timeZone: string;
  accountId: string;
  accountLabel: string;
  accountType: AccountType;
  categoryId: string;
  categoryLabel: string;
}

export interface SaveTransactionInput {
  description: string;
  type: Transaction['type'];
  /** Valor positivo em centavos (ADR 0010). */
  amountCents: number;
  /** Data e hora local, como "2026-12-20T14:35" (ADR 0011). */
  paidAt: string;
  /** Fuso IANA de quem registrou, como "America/Sao_Paulo". */
  timeZone: string;
  accountId: string;
  /** Categoria do sistema ou do usuário, do mesmo tipo da movimentação (ADR 0008). */
  categoryId: string;
}

/** Filtros de `GET /api/v1/transactions`; todos opcionais. */
export interface TransactionQuery {
  /** Primeiro dia, inclusivo, como "2026-12-01". */
  from?: string;
  /** Último dia, inclusivo. */
  to?: string;
  type?: Transaction['type'];
  accountId?: string;
  categoryId?: string;
  /** Trecho da descrição; maiúsculas e minúsculas são iguais. */
  q?: string;
  /** Página, a partir de 0. */
  page?: number;
  /** Itens por página, de 1 a 100; a API usa 50 quando não informado. */
  size?: number;
}

/** Uma página de movimentações; os totais valem para o filtro inteiro, não só para a página. */
export interface TransactionPage {
  items: Transaction[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  revenueCents: number;
  expenseCents: number;
}
