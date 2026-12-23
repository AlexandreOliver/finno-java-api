/*
 * Tipos que as telas usam. Contas, movimentações e transferências seguem o contrato da
 * API (ADRs 0008 a 0015). A cor das categorias é do frontend: a API não a guarda.
 */
import type { ApiCategory } from '../categories/model/category';

export type { CreateCategoryInput } from '../categories/model/category';

export type { Account, AccountType, CreateAccountInput, UpdateAccountInput } from '../accounts/model/account';
export type {
  SaveTransactionInput,
  Transaction,
  TransactionPage,
  TransactionQuery,
  TransactionType,
} from '../transactions/model/transaction';
export type { SaveTransferInput, Transfer } from '../transfers/model/transfer';

export const accountTypeLabel = {
  CASH: 'Espécie',
  BANK: 'Banco',
} as const;

export type Category = ApiCategory & {
  /** Cor usada em gráficos e marcadores. */
  color: string;
};

const EXPENSE_COLORS = ['#ff8a7e', '#f2c14e', '#7fb8ff', '#c9a7ff', '#7fe0d0', '#f7a8c8', '#ffb86b', '#8a9c94'];
const REVENUE_COLORS = ['#4fd08f', '#9be7bd', '#5fd3e6', '#b8e986'];

/** Dá a cada categoria uma cor fixa, na ordem em que a API as lista, separada por tipo. */
export function withColors(categories: ApiCategory[]): Category[] {
  const counters = { ENTRADA: 0, SAIDA: 0 };
  return categories.map(category => {
    const palette = category.appliesTo === 'ENTRADA' ? REVENUE_COLORS : EXPENSE_COLORS;
    const color = palette[counters[category.appliesTo] % palette.length];
    counters[category.appliesTo] += 1;
    return { ...category, color };
  });
}
