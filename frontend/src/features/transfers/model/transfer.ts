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
  amount: number;
  description: string | null;
  executedAt: string;
}

export interface SaveTransferInput {
  sourceAccountId: string;
  targetAccountId: string;
  amount: number;
  executedAt: string;
  description: string | null;
}
