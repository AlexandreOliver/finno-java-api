import type { AccountType } from '../../accounts/model/account';

export interface Transaction {
  id: string;
  description: string;
  type: 'SAIDA' | 'ENTRADA';
  amount: number;
  paidAt: string;
  accountId: string;
  accountLabel: string;
  accountType: AccountType;
  categoryId: string;
  categoryLabel: string;
}

export interface SaveTransactionInput {
  description: string;
  type: Transaction['type'];
  amount: number;
  paidAt: string;
  accountId: string;
  /** Categoria do sistema ou do usuário, do mesmo tipo da movimentação (ADR 0008). */
  categoryId: string;
}
