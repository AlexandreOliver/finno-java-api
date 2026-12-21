export type AccountType = 'CASH' | 'BANK';

export interface Account {
  id: string;
  label: string;
  type: AccountType;
  institutionName: string | null;
  /** Saldo atual em centavos (ADR 0010); pode ser negativo. */
  balanceCents: number;
}

export interface CreateAccountInput {
  label: string;
  type: AccountType;
  institutionName: string | null;
  /** Saldo inicial em centavos (ADR 0010); pode ser negativo. */
  openingBalanceCents: number;
}
