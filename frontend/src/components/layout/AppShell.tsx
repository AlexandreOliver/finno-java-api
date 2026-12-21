import type { ReactNode } from 'react';
import { ArrowLeftRight, LayoutDashboard, LogOut } from 'lucide-react';
import Logo from './Logo';

export type AppPage = 'dashboard' | 'transactions';

type AppShellProps = {
  current: AppPage;
  onNavigate: (page: AppPage) => void;
  onSignOut: () => void;
  totalBalance: string;
  children: ReactNode;
};

const navItems: { page: AppPage; label: string; icon: ReactNode }[] = [
  { page: 'dashboard', label: 'Visão geral', icon: <LayoutDashboard aria-hidden="true" size={17} /> },
  { page: 'transactions', label: 'Transações', icon: <ArrowLeftRight aria-hidden="true" size={17} /> },
];

export default function AppShell({ current, onNavigate, onSignOut, totalBalance, children }: AppShellProps) {
  return (
    <div className="flex min-h-screen flex-wrap bg-finno-bg text-sm">
      <aside className="flex max-w-full flex-[1_1_200px] flex-col gap-1 border-finno-line-soft px-3 py-4 lg:min-h-screen lg:max-w-56 lg:border-r">
        <div className="px-3 pb-4">
          <Logo />
        </div>
        <nav aria-label="Principal" className="flex flex-wrap gap-1 lg:flex-col">
          {navItems.map(item => {
            const active = item.page === current;
            return (
              <button
                aria-current={active ? 'page' : undefined}
                className={`flex h-10 items-center gap-2.5 rounded-lg px-3 text-left ${
                  active ? 'bg-finno-raised font-semibold text-finno-ink' : 'text-finno-muted hover:bg-finno-raised/60 hover:text-finno-ink'
                }`}
                key={item.page}
                onClick={() => onNavigate(item.page)}
                type="button"
              >
                {item.icon}
                {item.label}
              </button>
            );
          })}
        </nav>
        <div className="mt-4 hidden rounded-[10px] border border-finno-line p-3 lg:block">
          <p className="text-xs text-finno-muted">Saldo total</p>
          <p className="num mt-0.5 text-base font-semibold">{totalBalance}</p>
        </div>
        <button
          className="mt-auto hidden h-10 items-center gap-2.5 rounded-lg px-3 text-finno-muted hover:bg-finno-raised/60 hover:text-finno-ink lg:flex"
          onClick={onSignOut}
          type="button"
        >
          <LogOut aria-hidden="true" size={17} />
          Sair
        </button>
      </aside>

      <div className="flex min-w-0 flex-[999_1_640px] flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-finno-line-soft px-4 py-2 text-xs text-finno-muted sm:px-6">
          <span>Modo demonstração: dados fictícios, ainda sem conexão com a API.</span>
          <button className="h-8 rounded-md px-2 hover:text-finno-ink lg:hidden" onClick={onSignOut} type="button">
            Sair
          </button>
        </div>
        <main className="flex flex-col gap-3.5 px-4 py-5 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
