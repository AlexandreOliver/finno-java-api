export type AccountType = 'CASH' | 'BANK';

export interface Account {
  id: string;
  label: string;
  type: AccountType;
  institutionName: string | null;
  /** Saldo atual em centavos (ADR 0010); pode ser negativo. */
  balanceCents: number;
  /** Saldo na data de abertura, em centavos (ADR 0014). */
  openingBalanceCents: number;
  /** Data local de abertura, como "2026-01-15" (ADR 0014). */
  openedOn: string;
}

export interface CreateAccountInput {
  label: string;
  type: AccountType;
  institutionName: string | null;
  /** Saldo na data de abertura, em centavos (ADR 0010); pode ser negativo. */
  openingBalanceCents: number;
  /** Data local de abertura, como "2026-01-15"; não pode ser futura (ADR 0014). */
  openedOn: string;
}

/** Campos editáveis de uma conta (ADR 0015). O tipo não muda. */
export interface UpdateAccountInput {
  label: string;
  institutionName: string | null;
  /** Novo saldo na data de abertura; o saldo atual muda pela mesma diferença. */
  openingBalanceCents: number;
  openedOn: string;
}
