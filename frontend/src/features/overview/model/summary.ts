import type { AccountType } from '../../accounts/model/account';

/** Totais de um mês, como "2026-12". Valores em centavos. */
export interface MonthTotals {
  month: string;
  revenueCents: number;
  expenseCents: number;
  resultCents: number;
}

export interface CategoryAmount {
  categoryId: string;
  categoryLabel: string;
  amountCents: number;
}

/** Variação de uma conta no mês, com transferências (ADR 0013). */
export interface AccountChange {
  accountId: string;
  label: string;
  type: AccountType;
  institutionName: string | null;
  balanceCents: number;
  changeCents: number;
  transfersInCents: number;
  transfersOutCents: number;
}

/** Resposta de `GET /api/v1/summary/monthly`. */
export interface MonthlySummary {
  month: MonthTotals;
  previousMonth: MonthTotals;
  expensesByCategory: CategoryAmount[];
  accounts: AccountChange[];
}

export interface BalancePoint {
  /** Mês como "2026-01". */
  month: string;
  /** Saldo total no fim do mês; no mês corrente, o de agora. */
  balanceCents: number;
  /** As partes do saldo (ADR 0037), com as marcas de hoje das contas. */
  availableCents: number;
  reserveCents: number;
  investedCents: number;
  /** Emprestado e ainda não devolvido (ADR 0041); ausente numa API anterior a ele. */
  receivableCents?: number;
}

/** Resposta de `GET /api/v1/summary/balance-history`. */
export interface BalanceHistory {
  year: number;
  points: BalancePoint[];
}

/** Um mês de uma conta: saldo no fim do mês e o que entrou e saiu dela no mês, em centavos. */
export interface AccountMonthPoint {
  month: string;
  /** Antes da abertura, não conta o saldo inicial (ADR 0021). */
  balanceCents: number;
  /** Quanto o saldo mudou no mês; falta enquanto a API publicada é a anterior aos reembolsos (ADR 0042). */
  changeCents?: number;
  revenueCents: number;
  expenseCents: number;
  transfersInCents: number;
  transfersOutCents: number;
}

export interface AccountHistory {
  accountId: string;
  label: string;
  type: AccountType;
  institutionName: string | null;
  /** Data de abertura, como "2026-06-15". */
  openedOn: string;
  points: AccountMonthPoint[];
}

/** Resposta de `GET /api/v1/summary/account-balance-history`. */
export interface AccountBalanceHistory {
  year: number;
  accounts: AccountHistory[];
}
