import type { ReactNode } from 'react';
import { ArrowLeftRight, CalendarClock, ChartNoAxesCombined, LayoutDashboard, LogOut, Tags, Wallet } from 'lucide-react';
import Logo from '../../shared/components/Logo';

export type WorkspacePage = 'overview' | 'transactions' | 'accounts' | 'planning' | 'analysis' | 'categories';

type AppShellProps = {
  current: WorkspacePage;
  onNavigate: (page: WorkspacePage) => void;
  onSignOut: () => void;
  totalBalance: string;
  signOutError?: string;
  /** Nome de quem está logado, quando já carregado. */
  userName?: string;
  children: ReactNode;
};

const navItems: { page: WorkspacePage; label: string; shortLabel?: string; icon: ReactNode }[] = [
  { page: 'overview', label: 'Visão geral', icon: <LayoutDashboard aria-hidden="true" size={17} /> },
  { page: 'transactions', label: 'Transações', icon: <ArrowLeftRight aria-hidden="true" size={17} /> },
  { page: 'accounts', label: 'Contas', icon: <Wallet aria-hidden="true" size={17} /> },
  { page: 'planning', label: 'Planejamento', shortLabel: 'Planejar', icon: <CalendarClock aria-hidden="true" size={17} /> },
  { page: 'analysis', label: 'Análise', icon: <ChartNoAxesCombined aria-hidden="true" size={17} /> },
  { page: 'categories', label: 'Categorias', icon: <Tags aria-hidden="true" size={17} /> },
];

export default function AppShell({ current, onNavigate, onSignOut, totalBalance, signOutError, userName, children }: AppShellProps) {
  const signOutButton = (className: string) => (
    <button className={className} onClick={onSignOut} type="button">
      <LogOut aria-hidden="true" size={17} />
      Sair
    </button>
  );

  return (
    <div className="flex min-h-screen flex-wrap bg-finno-bg text-sm">
      <aside className="flex max-w-full flex-[1_1_200px] flex-col gap-1 border-finno-line-soft px-3 py-4 lg:min-h-screen lg:max-w-56 lg:border-r">
        <div className="flex items-center justify-between px-3 pb-4">
          <Logo />
          {signOutButton('flex h-10 items-center gap-2 rounded-lg px-2 text-finno-muted hover:text-finno-ink lg:hidden')}
        </div>
        {/* No celular, as cinco seções cabem numa linha, com o ícone acima do nome. */}
        <nav aria-label="Principal" className="grid grid-cols-6 gap-0.5 lg:flex lg:flex-col lg:gap-1">
          {navItems.map(item => {
            const active = item.page === current;
            return (
              <button
                aria-current={active ? 'page' : undefined}
                className={`flex h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-0.5 text-[10px] min-[420px]:text-[11px] lg:h-10 lg:flex-row lg:justify-start lg:gap-2.5 lg:px-3 lg:text-left lg:text-sm ${
                  active ? 'bg-finno-raised font-semibold text-finno-ink' : 'text-finno-muted hover:bg-finno-raised/60 hover:text-finno-ink'
                }`}
                key={item.page}
                onClick={() => onNavigate(item.page)}
                type="button"
              >
                {item.icon}
                {item.shortLabel ? (
                  <>
                    <span aria-hidden="true" className="max-w-full truncate lg:hidden">{item.shortLabel}</span>
                    <span className="max-w-full truncate max-lg:sr-only">{item.label}</span>
                  </>
                ) : (
                  <span className="max-w-full truncate">{item.label}</span>
                )}
              </button>
            );
          })}
        </nav>
        {userName && <p className="hidden truncate px-3 pt-3 text-xs text-finno-muted lg:block">Olá, <span className="text-finno-ink">{userName}</span></p>}
        <div className="mt-4 hidden rounded-[10px] border border-finno-line p-3 lg:block">
          <p className="text-xs text-finno-muted">Saldo total</p>
          <p className="num mt-0.5 text-base font-semibold">{totalBalance}</p>
        </div>
        {signOutButton('mt-auto hidden h-10 items-center gap-2.5 rounded-lg px-3 text-finno-muted hover:bg-finno-raised/60 hover:text-finno-ink lg:flex')}
      </aside>

      <div className="flex min-w-0 flex-[999_1_640px] flex-col">
        {signOutError && (
          <p className="px-4 pt-3 text-sm text-finno-red sm:px-6" role="alert">{signOutError}</p>
        )}
        <main className="flex flex-col gap-3.5 px-4 py-5 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
