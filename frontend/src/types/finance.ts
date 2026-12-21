/** Espelha o enum `TransactionType` do backend (ADR 0003). */
export type TransactionType = 'ENTRADA' | 'SAIDA';

export type Category = {
  id: string;
  label: string;
  /** Cor usada nos gráficos e marcadores da categoria. */
  color: string;
};

export type Account = {
  id: string;
  label: string;
  kind: string;
  /** Saldo no início do mês de referência, em centavos. */
  openingBalanceCents: number;
};

export type Transaction = {
  id: string;
  description: string;
  type: TransactionType;
  categoryId: string;
  accountId: string;
  /** Sempre positivo, em centavos; o sinal vem do tipo (ADR 0003). */
  amountCents: number;
  /** Data local no formato YYYY-MM-DD. */
  paidAt: string;
};

export type NewTransaction = Omit<Transaction, 'id'>;

export type BalancePoint = {
  /** Mês no formato YYYY-MM. */
  month: string;
  balanceCents: number;
};
