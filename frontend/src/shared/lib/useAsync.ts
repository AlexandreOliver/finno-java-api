import { useCallback, useEffect, useState, type DependencyList } from 'react';
import { ApiError } from '../api/ApiError';

export type AsyncState<T> = {
  data: T | null;
  /** Mensagem pronta para mostrar, ou vazia. */
  error: string;
  loading: boolean;
  reload: () => void;
};

/**
 * Executa `load` quando as dependências mudam e guarda o último resultado. Respostas
 * que chegam depois de uma troca de dependências são descartadas. Os dados anteriores
 * continuam visíveis enquanto a nova carga não termina.
 */
export function useAsync<T>(load: () => Promise<T>, deps: DependencyList, fallbackError = 'Não foi possível carregar os dados.'): AsyncState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    load()
      .then(result => {
        if (active) {
          setData(result);
        }
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(reason instanceof ApiError ? reason.message : fallbackError);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
    // `load` muda a cada render; quem chama declara as dependências reais.
  }, [...deps, attempt]);

  const reload = useCallback(() => setAttempt(value => value + 1), []);
  return { data, error, loading, reload };
}

/** Mensagem de erro pronta para mostrar. */
export function errorMessage(reason: unknown, fallback: string): string {
  return reason instanceof ApiError ? reason.message : fallback;
}
