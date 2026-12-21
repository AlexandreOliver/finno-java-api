import type { AccountType } from '../../accounts/model/account';

/**
 * Transferência entre dois locais de dinheiro do mesmo usuário (ADR 0007).
 * Não é receita nem despesa: só muda onde o dinheiro está.
 */
export interface Transfer {
  id: string;
  sourceAccountId: string;
  sourceAccountLabel: string;
  sourceAccountType: AccountType;
  targetAccountId: string;
  targetAccountLabel: string;
  targetAccountType: AccountType;
  /** Valor positivo em centavos (ADR 0010). */
  amountCents: number;
  description: string | null;
  executedAt: string;
}

export interface SaveTransferInput {
  sourceAccountId: string;
  targetAccountId: string;
  /** Valor positivo em centavos (ADR 0010). */
  amountCents: number;
  executedAt: string;
  description: string | null;
}
