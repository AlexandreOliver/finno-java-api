import { createContext, useContext, useMemo, useReducer, type ReactNode } from 'react';
import type { Account, AccountInput, BalancePoint, Category, MonthTotals, Transaction, TransactionInput } from './model';
import {
  SAMPLE_MONTH,
  sampleAccounts,
  sampleBalanceHistory,
  sampleCategories,
  samplePreviousMonth,
  sampleTransactions,
} from './sampleData';

/*
 * Fonte de dados da interface. Por enquanto guarda tudo em memória, a partir dos
 * dados de exemplo; a troca por uma fonte ligada à API deve manter esta interface.
 */

type FinanceState = {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
};

type Action =
  | { type: 'addTransaction'; transaction: Transaction }
  | { type: 'updateTransaction'; transaction: Transaction }
  | { type: 'deleteTransaction'; id: string }
  | { type: 'addAccount'; account: Account };

function reducer(state: FinanceState, action: Action): FinanceState {
  switch (action.type) {
    case 'addTransaction':
      return { ...state, transactions: [...state.transactions, action.transaction] };
    case 'updateTransaction':
      return {
        ...state,
        transactions: state.transactions.map(item => (item.id === action.transaction.id ? action.transaction : item)),
      };
    case 'deleteTransaction':
      return { ...state, transactions: state.transactions.filter(item => item.id !== action.id) };
    case 'addAccount':
      return { ...state, accounts: [...state.accounts, action.account] };
  }
}

type FinanceData = FinanceState & {
  /** Mês exibido no painel (YYYY-MM). */
  referenceMonth: string;
  balanceHistory: BalancePoint[];
  previousMonth: MonthTotals;
  addTransaction: (input: TransactionInput) => void;
  updateTransaction: (id: string, input: TransactionInput) => void;
  deleteTransaction: (id: string) => void;
  addAccount: (input: AccountInput) => void;
};

const FinanceDataContext = createContext<FinanceData | null>(null);

let nextId = 0;
function newId(prefix: string): string {
  nextId += 1;
  return `${prefix}-${Date.now().toString(36)}-${nextId}`;
}

export function FinanceDataProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, {
    accounts: sampleAccounts,
    categories: sampleCategories,
    transactions: sampleTransactions,
  });

  const value = useMemo<FinanceData>(() => ({
    ...state,
    referenceMonth: SAMPLE_MONTH,
    balanceHistory: sampleBalanceHistory,
    previousMonth: samplePreviousMonth,
    addTransaction: input => dispatch({ type: 'addTransaction', transaction: { ...input, id: newId('t') } }),
    updateTransaction: (id, input) => dispatch({ type: 'updateTransaction', transaction: { ...input, id } }),
    deleteTransaction: id => dispatch({ type: 'deleteTransaction', id }),
    addAccount: input => dispatch({ type: 'addAccount', account: { ...input, id: newId('a') } }),
  }), [state]);

  return <FinanceDataContext.Provider value={value}>{children}</FinanceDataContext.Provider>;
}

export function useFinanceData(): FinanceData {
  const context = useContext(FinanceDataContext);
  if (!context) {
    throw new Error('useFinanceData deve ser usado dentro de FinanceDataProvider.');
  }
  return context;
}
