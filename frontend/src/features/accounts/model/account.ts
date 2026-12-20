export type AccountType = 'CASH' | 'BANK';

export interface Account {
  id: string;
  label: string;
  type: AccountType;
  institutionName: string | null;
  balance: number;
}

export interface CreateAccountInput {
  label: string;
  type: AccountType;
  institutionName: string | null;
  openingBalance: number;
}
