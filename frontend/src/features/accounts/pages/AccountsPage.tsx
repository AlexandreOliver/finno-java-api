import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../../shared/api/ApiError';
import { createAccount, fetchAccounts } from '../api/accountsApi';
import AccountForm from '../components/AccountForm';
import AccountList from '../components/AccountList';
import type { Account, CreateAccountInput } from '../model/account';

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [feedbackType, setFeedbackType] = useState<'error' | 'success'>('error');
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    fetchAccounts()
      .then(result => {
        if (active) {
          setAccounts(result);
        }
      })
      .catch(error => {
        if (active) {
          setLoadError(error instanceof ApiError ? error.message : 'Não foi possível carregar suas carteiras.');
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const handleCreate = useCallback(async (input: CreateAccountInput): Promise<boolean> => {
    setFeedback('');
    setIsSubmitting(true);

    try {
      const created = await createAccount(input);
      setAccounts(current => [...current, created]);
      setFeedbackType('success');
      setFeedback('Carteira ou conta cadastrada.');
      return true;
    } catch (error) {
      setFeedbackType('error');
      setFeedback(error instanceof ApiError ? error.message : 'Não foi possível conectar à API. Tente novamente.');
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  return (
    <section aria-labelledby="accounts-title">
      <p className="text-sm font-bold uppercase tracking-wide text-finno-green">Onde está seu dinheiro</p>
      <h1 className="mt-2 font-display text-4xl text-finno-green-deep" id="accounts-title">Carteiras</h1>
      <p className="mt-3 leading-7 text-finno-muted">Organize dinheiro físico e saldos mantidos em bancos.</p>

      <div className="mt-7 grid items-start gap-8 lg:grid-cols-[1.2fr_0.8fr]">
        <section aria-labelledby="wallet-list-title">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-2xl text-finno-green-deep" id="wallet-list-title">Carteiras e contas</h2>
            {!isLoading && <span className="text-xs text-finno-muted">{accounts.length} locais</span>}
          </div>
          {loadError ? (
            <p className="mt-4 text-sm text-finno-negative" role="alert">{loadError}</p>
          ) : (
            <AccountList accounts={accounts} isLoading={isLoading} />
          )}
        </section>

        <AccountForm
          feedback={feedback}
          feedbackType={feedbackType}
          isSubmitting={isSubmitting}
          onSubmit={handleCreate}
        />
      </div>
    </section>
  );
}
