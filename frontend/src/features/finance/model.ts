/*
 * Contrato de dados que a interface precisa. É definido pelo frontend, não pelas
 * respostas atuais da API: a integração deve converter o que a API devolve para
 * estes tipos. As diferenças estão em docs/api/rotas-pendentes.md.
 */

/** Espelha o enum `TransactionType` do backend (ADR 0003). */
export type TransactionType = 'ENTRADA' | 'SAIDA';

export type AccountKind = 'CHECKING' | 'SAVINGS' | 'CASH';

export const accountKindLabel: Record<AccountKind, string> = {
  CHECKING: 'Corrente',
  SAVINGS: 'Poupança',
  CASH: 'Dinheiro',
};

export type Category = {
  id: string;
  label: string;
  /** Tipo de movimentação em que a categoria faz sentido. */
  appliesTo: TransactionType;
  /** Cor usada em gráficos e marcadores. */
  color: string;
};

export type Account = {
  id: string;
  label: string;
  kind: AccountKind;
  institutionName: string | null;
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

export type TransactionInput = Omit<Transaction, 'id'>;

export type AccountInput = Omit<Account, 'id'>;

export type BalancePoint = {
  /** Mês no formato YYYY-MM. */
  month: string;
  balanceCents: number;
};

export type MonthTotals = {
  revenueCents: number;
  expenseCents: number;
};
