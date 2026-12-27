import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError } from '../../shared/api/ApiError';
import {
  createAccount as apiCreateAccount,
  deleteAccount as apiDeleteAccount,
  fetchAccounts,
  updateAccount as apiUpdateAccount,
} from '../accounts/api/accountsApi';
import {
  createCategory as apiCreateCategory,
  deleteCategory as apiDeleteCategory,
  fetchCategories,
  setCategoryEssential as apiSetCategoryEssential,
} from '../categories/api/categoriesApi';
import {
  createTransaction as apiCreateTransaction,
  deleteTransaction as apiDeleteTransaction,
  updateTransaction as apiUpdateTransaction,
} from '../transactions/api/transactionsApi';
import { createTransfer as apiCreateTransfer, deleteTransfer as apiDeleteTransfer } from '../transfers/api/transfersApi';
import {
  withColors,
  type Account,
  type Category,
  type CreateAccountInput,
  type CreateCategoryInput,
  type SaveTransactionInput,
  type SaveTransferInput,
  type UpdateAccountInput,
} from './model';

/*
 * Dados compartilhados pelas telas, vindos da API. Contas e categorias ficam aqui; cada
 * tela busca o que é só dela (resumos, páginas de transações, transferências) e repete a
 * busca quando `version` muda. Toda gravação recarrega as contas, cujos saldos mudam, ou as
 * categorias, quando é uma delas, e incrementa `version`. Erros das gravações chegam a quem chamou como `ApiError`.
 */

type LoadStatus = 'loading' | 'ready' | 'error';

type FinanceData = {
  status: LoadStatus;
  loadError: string;
  accounts: Account[];
  categories: Category[];
  /** Muda depois de cada gravação; as telas usam para buscar de novo. */
  version: number;
  reload: () => void;
  /**
   * Executa uma gravação feita fora daqui, como as dos planejados (ADR 0026), e depois recarrega
   * as contas e avisa as telas, como as demais.
   */
  runWrite: (write: () => Promise<unknown>) => Promise<void>;
  createTransaction: (input: SaveTransactionInput) => Promise<void>;
  updateTransaction: (id: string, input: SaveTransactionInput) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  createAccount: (input: CreateAccountInput) => Promise<void>;
  updateAccount: (id: string, input: UpdateAccountInput) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;
  createTransfer: (input: SaveTransferInput) => Promise<void>;
  deleteTransfer: (id: string) => Promise<void>;
  createCategory: (input: CreateCategoryInput) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  setCategoryEssential: (id: string, essential: boolean) => Promise<void>;
};

const FinanceDataContext = createContext<FinanceData | null>(null);

export function FinanceDataProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [loadError, setLoadError] = useState('');
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [version, setVersion] = useState(0);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setStatus('loading');
    Promise.all([fetchAccounts(), fetchCategories()])
      .then(([loadedAccounts, loadedCategories]) => {
        if (active) {
          setAccounts(loadedAccounts);
          setCategories(withColors(loadedCategories));
          setStatus('ready');
        }
      })
      .catch((reason: unknown) => {
        if (active) {
          setLoadError(reason instanceof ApiError ? reason.message : 'Não foi possível carregar seus dados.');
          setStatus('error');
        }
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  /** Executa a gravação, recarrega as contas e avisa as telas. */
  const afterWrite = useCallback(async (write: () => Promise<unknown>) => {
    await write();
    try {
      setAccounts(await fetchAccounts());
    } finally {
      setVersion(value => value + 1);
    }
  }, []);

  /** Grava uma categoria e recarrega a lista, que dá as cores às telas. */
  const afterCategoryWrite = useCallback(async (write: () => Promise<unknown>) => {
    await write();
    try {
      setCategories(withColors(await fetchCategories()));
    } finally {
      setVersion(value => value + 1);
    }
  }, []);

  const value = useMemo<FinanceData>(() => ({
    status,
    loadError,
    accounts,
    categories,
    version,
    reload: () => setAttempt(current => current + 1),
    runWrite: afterWrite,
    createTransaction: input => afterWrite(() => apiCreateTransaction(input)),
    updateTransaction: (id, input) => afterWrite(() => apiUpdateTransaction(id, input)),
    deleteTransaction: id => afterWrite(() => apiDeleteTransaction(id)),
    createAccount: input => afterWrite(() => apiCreateAccount(input)),
    updateAccount: (id, input) => afterWrite(() => apiUpdateAccount(id, input)),
    deleteAccount: id => afterWrite(() => apiDeleteAccount(id)),
    createTransfer: input => afterWrite(() => apiCreateTransfer(input)),
    deleteTransfer: id => afterWrite(() => apiDeleteTransfer(id)),
    createCategory: input => afterCategoryWrite(() => apiCreateCategory(input)),
    deleteCategory: id => afterCategoryWrite(() => apiDeleteCategory(id)),
    setCategoryEssential: (id, essential) => afterCategoryWrite(() => apiSetCategoryEssential(id, essential)),
  }), [status, loadError, accounts, categories, version, afterWrite, afterCategoryWrite]);

  return <FinanceDataContext.Provider value={value}>{children}</FinanceDataContext.Provider>;
}

export function useFinanceData(): FinanceData {
  const context = useContext(FinanceDataContext);
  if (!context) {
    throw new Error('useFinanceData deve ser usado dentro de FinanceDataProvider.');
  }
  return context;
}
