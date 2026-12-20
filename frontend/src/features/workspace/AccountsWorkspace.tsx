import { useState, type ComponentType, type KeyboardEvent } from 'react';
import { Landmark, LogOut } from 'lucide-react';
import { ApiError } from '../../shared/api/ApiError';
import { useAuth } from '../auth/context/AuthContext';
import AccountsPage from '../accounts/pages/AccountsPage';
import OverviewPage from '../overview/pages/OverviewPage';
import TransactionsPage from '../transactions/pages/TransactionsPage';

const tabs = [
  { id: 'overview', label: 'Visão geral' },
  { id: 'transactions', label: 'Movimentações' },
  { id: 'accounts', label: 'Carteiras' },
] as const;

type TabId = typeof tabs[number]['id'];

const pages: Record<TabId, ComponentType> = {
  overview: OverviewPage,
  transactions: TransactionsPage,
  accounts: AccountsPage,
};

export default function AccountsWorkspace() {
  const { logout } = useAuth();
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [logoutError, setLogoutError] = useState('');
  const ActivePage = pages[activeTab];

  async function handleLogout() {
    setLogoutError('');
    try {
      await logout();
    } catch (error) {
      setLogoutError(error instanceof ApiError ? error.message : 'Não foi possível encerrar a autenticação.');
    }
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const currentIndex = tabs.findIndex(tab => tab.id === activeTab);
    let nextIndex: number | undefined;

    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % tabs.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = tabs.length - 1;
    }

    if (nextIndex !== undefined) {
      event.preventDefault();
      const tab = tabs[nextIndex];
      setActiveTab(tab.id);
      document.getElementById(`workspace-tab-${tab.id}`)?.focus();
    }
  }

  return (
    <div className="min-h-screen bg-finno-canvas text-finno-ink">
      <header className="border-b border-finno-border bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:px-12">
          <a href="#inicio" className="flex items-center gap-2.5" aria-label="Finno, início">
            <span className="grid size-10 place-items-center rounded-xl bg-finno-green text-white">
              <Landmark aria-hidden="true" size={21} />
            </span>
            <span className="font-display text-2xl font-bold text-finno-green-deep">Finno</span>
          </a>
          <button
            className="inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-semibold text-finno-muted hover:bg-finno-canvas hover:text-finno-green-deep"
            onClick={handleLogout}
            type="button"
          >
            <LogOut aria-hidden="true" size={17} />
            Sair
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 lg:px-12 lg:py-12">
        {logoutError && <p className="mb-4 text-sm text-finno-negative" role="alert">{logoutError}</p>}
        <div aria-label="Seções financeiras" className="overflow-x-auto border-b border-finno-border" role="tablist">
          {tabs.map(tab => (
            <button
              aria-controls="workspace-tabpanel"
              aria-selected={activeTab === tab.id}
              className={`mr-6 border-b-2 px-1 pb-3 text-sm font-bold transition-colors ${
                activeTab === tab.id
                  ? 'border-finno-green text-finno-green-deep'
                  : 'border-transparent text-finno-muted hover:text-finno-green'
              }`}
              id={`workspace-tab-${tab.id}`}
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={handleTabKeyDown}
              role="tab"
              tabIndex={activeTab === tab.id ? 0 : -1}
              type="button"
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div
          aria-labelledby={`workspace-tab-${activeTab}`}
          className="pt-8"
          id="workspace-tabpanel"
          role="tabpanel"
          tabIndex={0}
        >
          <ActivePage />
        </div>
      </main>
    </div>
  );
}
