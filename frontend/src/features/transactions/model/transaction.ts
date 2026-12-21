import type { AccountType } from '../../accounts/model/account';

export interface Transaction {
  id: string;
  description: string;
  type: 'SAIDA' | 'ENTRADA';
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
